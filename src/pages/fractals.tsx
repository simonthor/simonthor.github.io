import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, PointerEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { parse } from 'mathjs';
import type { FunctionNode, MathNode, OperatorNode } from 'mathjs';
import styled from 'styled-components';

type ViewPosition = {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
};

type ScreenPosition = {
    x: number;
    y: number;
};

type RGB = [number, number, number];

type FractalConfig = ViewPosition & {
    maxIterations: number;
    resolution: number;
    shadeStart: string;
    shadeEnd: string;
    setColor: string;
    Function: string;
    // imagFunction: string;
};

const Layout = styled.div`
    display: flex;
    justify-content: space-between;
    gap: 20px;

    & .fractal-controls {
        flex: 0 0 40%;
        font-size: 1.5em;
    }

    & .fractal-section {
        flex: 1;
        min-width: 0;
    }

    /* On small screens, the viewer is above the controls */
    @media (max-width: 800px) {
        flex-direction: column-reverse;

        & .fractal-controls {
            flex: none;
            font-size: 1.2em;
        }
    }
`;

const Canvas = styled.canvas`
    display: block;
    max-width: 100%;
    cursor: grab;
    /* Fingers move and zoom the fractal instead of the page */
    touch-action: none;

    &:active {
        cursor: grabbing;
    }
`;

/**
 * Handler for mathjs that writes a formula as GLSL. Numbers become floats and everything else is complex, i.e. a vec2.
 * The GLSL function cx() turns a float into a complex number and leaves complex numbers as they are.
 * Anything that is not handled here (such as z.x or GLSL functions) is written as in the formula.
 */
const toGLSL = (node: MathNode, options: object): string | undefined => {
    if (node.type === 'ConstantNode') {
        const number = node.toString();
        // Without a decimal point, GLSL would read the number as an integer
        return /[.e]/.test(number) ? number : number + '.0';
    }

    if (node.type === 'OperatorNode') {
        const { op, args } = node as OperatorNode;
        const [a, b] = args.map(arg => arg.toString(options));
        if (args.length === 1) return op === '-' ? `(-${a})` : undefined;
        switch (op) {
            case '+': return `cx_add(cx(${a}), cx(${b}))`;
            case '-': return `cx_sub(cx(${a}), cx(${b}))`;
            case '*': return `cx_mul(cx(${a}), cx(${b}))`;
            case '/': return `cx_div(cx(${a}), cx(${b}))`;
            case '^': return `cx_pow(cx(${a}), ${b})`;
        }
    }

    if (node.type === 'FunctionNode') {
        const { fn, args } = node as FunctionNode;
        const translated = args.map(arg => arg.toString(options));
        if (fn.name === 'pow') return `cx_pow(cx(${translated[0]}), ${translated[1]})`;
        if (['sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'conj', 'arg'].includes(fn.name)) {
            return `cx_${fn.name}(${translated.map(arg => `cx(${arg})`).join(', ')})`;
        }
    }
};

const noWebGLMessage = 'WebGL not supported :(';

const Fractals = () => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [copySuccess, setCopySuccess] = useState<boolean>(false);

    // Three different colors: one for the inside of the set, one for the outside, and one in-between.
    // Interpolation is done between the two last colors
    const [shadeStart, setShadeStart] = useState<string>('#F66151');
    const [shadeEnd, setShadeEnd] = useState<string>('#241F31');
    const [setColor, setSetColor] = useState<string>('#000000');
    
    const [maxIterations, setMaxIterations] = useState<number>(32);
    const [resolution, setResolution] = useState<number>(500);
    // Add state for managing view position
    const [viewPosition, setViewPosition] = useState<ViewPosition>({
        xMin: -2, xMax: 1,
        yMin: -1.5, yMax: 1.5
    });

    // Positions of the pressed mouse button or the fingers on the canvas, for panning and zooming
    const pointers = useRef(new Map<number, ScreenPosition>());
    
    const [Function, setFunction] = useState<string>('z^2 + c');
    const [localFunction, setLocalFunction] = useState<string>('z^2 + c');
    const [functionError, setFunctionError] = useState<string>('');
    const [Expr, setExpr] = useState<string>('');
    
    const [fractalConfig, setFractalConfig] = useSearchParams();
    
    // Parse and transform the function expression in an effect to avoid render-phase state updates
    useEffect(() => {
        try {
            const expr = parse(Function).toString({ handler: toGLSL });
            console.log(expr);
            setExpr(expr);
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : String(e);
            setFunctionError('Error parsing function: ' + message);
            setExpr('');
        }
    }, [Function]);

    // Debounce function input updates — only update Function state every 500ms
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setFunction(localFunction);
        }, 500);
        return () => clearTimeout(timer);
    }, [localFunction]);

    // Function to render the fractal with current view position
    const renderFractal = (): void => {
        const canvas = canvasRef.current;
        // The function is empty before it has been parsed and when it could not be parsed
        if (!canvas || !Expr) return;

        const width = canvas.width;
        const height = canvas.height;

        // Fractal parameters
        const { xMin, xMax, yMin, yMax } = viewPosition;

        // Try to use WebGL for acceleration
        const gl = (canvas.getContext('webgl', {preserveDrawingBuffer: true}) ??
            canvas.getContext('experimental-webgl', {preserveDrawingBuffer: true})) as WebGLRenderingContext | null;
        const hexToRGB = (h: string): RGB => {
            const r = Number.parseInt(h.slice(1, 3), 16) / 255;
            const g = Number.parseInt(h.slice(3, 5), 16) / 255;
            const b = Number.parseInt(h.slice(5, 7), 16) / 255;
            return [r, g, b];
        };

        if (!gl) {
            setFunctionError(noWebGLMessage);
            return;
        }

        // Convert JS user expressions to GLSL-ish expressions
        // const toGLSL = (expr: string): string => {
        //     if (!expr) return '0.0';
            
        //     // Convert integer literals to float literals (e.g. 2 -> 2.0) so GLSL doesn't try to mix int*float
        //     // Note: this targets standalone integer tokens and avoids touching things like property names.
        //     let s = expr.replace(/(\b\d+)(?!\.)\b/g, '$1.0');
            
        //     // Replace power operator a ^ b with pow(a,b) (simple heuristic)
        //     s = s.replace(/([0-9A-Za-z_\)\.\]\}]+)\s*\^\s*([0-9A-Za-z_\(\.\[\{]+)/g, 'pow($1,$2)');

        //     return s;
        // };
        // const realExpr = toGLSL(realFunction);
        // const imagExpr = toGLSL(imagFunction);

        // Basic passthrough vertex shader
        const vsSource = `
        attribute vec2 a_position;
        varying vec2 v_uv;
        void main() {
            // map from [-1,1] -> [0,1], then flip Y to match canvas coord system
            v_uv = vec2(a_position.x * 0.5 + 0.5, 1.0 - (a_position.y * 0.5 + 0.5));
            gl_Position = vec4(a_position, 0.0, 1.0);
        }
        `;
        const rgbSet = hexToRGB(setColor);

        // Fragment shader performs iterations in GPU
        const fsSource = `
        // Use high precision for better zoom levels
        precision highp float;

        varying vec2 v_uv;
        uniform vec2 u_resolution;
        uniform float u_xMin;
        uniform float u_xMax;
        uniform float u_yMin;
        uniform float u_yMax;
        uniform int u_maxIter;
        uniform vec3 u_color_start;
        uniform vec3 u_color_end;

        #define sqr(a) (a.x*a.x + a.y*a.y)
        #define PI 3.14159265

        // Functions copied from https://github.com/julesb/glsl-util/blob/master/complexvisual.glsl
        // The code generated from the user expression uses cx() to turn real numbers into complex ones
        vec2 cx(float a) {return vec2(a, 0.0);}
        vec2 cx(vec2 a) {return a;}

        vec2 cx_add(vec2 a, vec2 b) {return a + b;}
        vec2 cx_sub(vec2 a, vec2 b) {return a - b;}
        vec2 cx_mul(vec2 a, vec2 b) {return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x);}
        vec2 cx_div(vec2 a, vec2 b) {return vec2(((a.x*b.x+a.y*b.y)/(b.x*b.x+b.y*b.y)),((a.y*b.x-a.x*b.y)/(b.x*b.x+b.y*b.y)));}
        #define cx_modulus(a) length(a)
        vec2 cx_conj(vec2 a) {return vec2(a.x,-a.y);}
        float cx_arg(vec2 a) {return atan(a.y,a.x);}
        #define Re(a) vec2(a.x, 0.0)
        #define Im(a) vec2(0.0, a.y)

        vec2 cx_to_polar(vec2 a) {
            float phi = atan(a.y, a.x);
            float r = sqrt(sqr(a));
            return vec2(r, phi);
        }

        vec2 cx_sqrt(vec2 a) {
            float r = sqrt(sqr(a));
            float rpart = sqrt(0.5*(r+a.x));
            float ipart = sqrt(0.5*(r-a.x));
            if (a.y < 0.0) ipart = -ipart;
            return vec2(rpart,ipart);
        }
        
        vec2 cx_pow(vec2 v, float p) {
            vec2 z = cx_to_polar(v);
            return pow(z.x, p) * vec2(cos(z.y * p), sin(z.y * p));
        }
        
        // GLSL has no sinh and cosh in WebGL 1
        float sinh_(float a) {return 0.5 * (exp(a) - exp(-a));}
        float cosh_(float a) {return 0.5 * (exp(a) + exp(-a));}
        vec2 cx_sin(vec2 a) {return vec2(sin(a.x) * cosh_(a.y), cos(a.x) * sinh_(a.y));}
        vec2 cx_cos(vec2 a) {return vec2(cos(a.x) * cosh_(a.y), -sin(a.x) * sinh_(a.y));}
        vec2 cx_tan(vec2 a) {return cx_div(cx_sin(a), cx_cos(a));}
        vec2 cx_exp(vec2 a) {return exp(a.x) * vec2(cos(a.y), sin(a.y));}
        vec2 cx_log(vec2 a) {return vec2(log(length(a)), cx_arg(a));}

        // Complex exponent. 0 to any power is set to 0, since its logarithm is infinite
        vec2 cx_pow(vec2 a, vec2 b) {
            if (a == vec2(0.0)) return a;
            return cx_exp(cx_mul(b, cx_log(a)));
        }

        vec2 i = vec2(0.0, 1.0); // imaginary unit

        void main() {
            vec2 frag = v_uv * u_resolution;
            float x = frag.x;
            float y = frag.y;
            float cr = u_xMin + (x / u_resolution.x) * (u_xMax - u_xMin);
            float ci = u_yMin + (y / u_resolution.y) * (u_yMax - u_yMin);
            vec2 c = vec2(cr, ci);

            vec2 z = vec2(0.0, 0.0);
            int iter = 0;
            
            // GLSL requires constant loop bound; set safely above typical max
            const int MAX_LOOP = 512;
            for (int i_iter = 0; i_iter < MAX_LOOP; i_iter++) {
                if (i_iter >= u_maxIter) break;

                // Injected user expressions (must use z,c and the supported operators and functions)
                z = cx(${Expr});

                if (sqr(z) > 4.0) {
                    iter = i_iter + 1;
                    break;
                }

                // if we reach the max provided iter without escape, mark as inside
                if (i_iter == u_maxIter - 1) {
                    iter = u_maxIter;
                }
            }

            if (iter == u_maxIter) {
                gl_FragColor = vec4(${rgbSet[0]}, ${rgbSet[1]}, ${rgbSet[2]}, 1.0);
            } else {
                float t = float(iter) / float(u_maxIter);
                vec3 col = u_color_end + t * (u_color_start - u_color_end);
                gl_FragColor = vec4(col, 1.0);
            }
        }
        `;

        // Compile helpers
        const compile = (src: string, type: number): WebGLShader => {
            const sh = gl.createShader(type);
            if (!sh) {
                throw new Error('Failed to create shader');
            }
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
                const err = gl.getShaderInfoLog(sh) ?? 'Unknown shader compilation error';
                gl.deleteShader(sh);
                throw new Error(err);
            }
                return sh;
        };

        let program: WebGLProgram | null = null;
        try {
            const vs = compile(vsSource, gl.VERTEX_SHADER);
            const fs = compile(fsSource, gl.FRAGMENT_SHADER);
            const createdProgram = gl.createProgram();
            if (!createdProgram) {
                throw new Error('Failed to create shader program');
            }
            program = createdProgram;
            gl.attachShader(program, vs);
            gl.attachShader(program, fs);
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                throw new Error(gl.getProgramInfoLog(program) ?? 'Unknown program linking error');
            }
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : String(e);
            setFunctionError('Error in shader: ' + message);
            return;
        }
        
        if (program) {
            gl.viewport(0, 0, width, height);
            gl.clearColor(0,0,0,1);
            gl.clear(gl.COLOR_BUFFER_BIT);

            const posLoc = gl.getAttribLocation(program, 'a_position');
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            // full-screen triangle strip
            const verts = new Float32Array([
                -1, -1,
                1, -1,
                -1, 1,
                1, 1
            ]);
            gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

            gl.useProgram(program);
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            // set uniforms
            const u_resolution = gl.getUniformLocation(program, 'u_resolution');
            const u_xMin = gl.getUniformLocation(program, 'u_xMin');
            const u_xMax = gl.getUniformLocation(program, 'u_xMax');
            const u_yMin = gl.getUniformLocation(program, 'u_yMin');
            const u_yMax = gl.getUniformLocation(program, 'u_yMax');
            const u_maxIter = gl.getUniformLocation(program, 'u_maxIter');
            // When the fractal has the maximum iteration value, it should be shadeStart. If it has the minimum iteration value (1), it should be shadeEnd. So we want to interpolate from shadeEnd to shadeStart as iteration goes from 1 to maxIterations. This means the base color (when t=0) is shadeEnd, and we add (shadeStart - shadeEnd) * t to it.
            const u_color_start = gl.getUniformLocation(program, 'u_color_start');
            const u_color_end = gl.getUniformLocation(program, 'u_color_end');

            gl.uniform2f(u_resolution, width, height);
            gl.uniform1f(u_xMin, xMin);
            gl.uniform1f(u_xMax, xMax);
            gl.uniform1f(u_yMin, yMin);
            gl.uniform1f(u_yMax, yMax);
            gl.uniform1i(u_maxIter, Math.min(maxIterations, 512));
            const rgbStart = hexToRGB(shadeStart);
            const rgbEnd = hexToRGB(shadeEnd);
            gl.uniform3f(u_color_start, rgbStart[0], rgbStart[1], rgbStart[2]);
            gl.uniform3f(u_color_end, rgbEnd[0], rgbEnd[1], rgbEnd[2]);

            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

            // Done with WebGL rendering - skip 2D putImageData
            setFunctionError('');

            return;
        }
    };

    // Debounced URL sync — updates query params 500ms after the last state change
    // This avoids crashing the browser when the states are updated too frequently, because the URL cannot update infinitely fast in most browsers. 
    // It also allows users to change multiple parameters (e.g. pan and zoom) without filling their URL history with intermediate states.
    useEffect(() => {
        const timer = window.setTimeout(() => {
            const nextConfig: Record<string, string> = {
                xMin: String(viewPosition.xMin),
                xMax: String(viewPosition.xMax),
                yMin: String(viewPosition.yMin),
                yMax: String(viewPosition.yMax),
                maxIterations: String(maxIterations),
                resolution: String(resolution),
                shadeStart,
                shadeEnd,
                setColor,
                Function: localFunction
            };
            setFractalConfig(nextConfig, { replace: true });
        }, 500);
        return () => clearTimeout(timer);
    }, [viewPosition, maxIterations, resolution, localFunction, shadeStart, shadeEnd, setColor]);

    // Set parameters from URL on initial load
    useEffect(() => {
        const parseFloatParam = (key: string, fallback: number): number => {
            const value = fractalConfig.get(key);
            if (value === null) return fallback;
            const parsed = Number.parseFloat(value);
            return Number.isFinite(parsed) ? parsed : fallback;
        };

        const parseIntParam = (key: string, fallback: number): number => {
            const value = fractalConfig.get(key);
            if (value === null) return fallback;
            const parsed = Number.parseInt(value, 10);
            return Number.isFinite(parsed) ? parsed : fallback;
        };

        const config: FractalConfig = {
            xMin: parseFloatParam('xMin', -2),
            xMax: parseFloatParam('xMax', 1),
            yMin: parseFloatParam('yMin', -1.5),
            yMax: parseFloatParam('yMax', 1.5),
            maxIterations: parseIntParam('maxIterations', 32),
            resolution: parseIntParam('resolution', 500),
            shadeStart: fractalConfig.get('shadeStart') ?? '#F66151',
            shadeEnd: fractalConfig.get('shadeEnd') ?? '#241F31',
            setColor: fractalConfig.get('setColor') ?? '#000000',
            Function: fractalConfig.get('Function') ?? 'z^2 + c',
        };
        setViewPosition({
            xMin: config.xMin,
            xMax: config.xMax,
            yMin: config.yMin,
            yMax: config.yMax
        });
        setMaxIterations(config.maxIterations);
        setResolution(config.resolution);
        setShadeStart(config.shadeStart);
        setShadeEnd(config.shadeEnd);
        setSetColor(config.setColor);
        setFunction(config.Function);
        setLocalFunction(config.Function);
        // setImagFunction(config.imagFunction);
    }, []);

    // Initial render
    useEffect(() => {
        renderFractal();
    }, [viewPosition, maxIterations, resolution, Expr, shadeStart, shadeEnd, setColor]);


    // Move and zoom the view so that the point of the fractal at one screen position ends up at another one
    const moveView = (from: ScreenPosition, to: ScreenPosition, zoomFactor: number): void => {
        const rect = canvasRef.current.getBoundingClientRect();
        setViewPosition(({ xMin, xMax, yMin, yMax }) => {
            const rangeX = xMax - xMin;
            const rangeY = yMax - yMin;
            const newRangeX = rangeX * zoomFactor;
            const newRangeY = rangeY * zoomFactor;
            const newXMin = xMin + (from.x - rect.left) / rect.width * rangeX - (to.x - rect.left) / rect.width * newRangeX;
            const newYMin = yMin + (from.y - rect.top) / rect.height * rangeY - (to.y - rect.top) / rect.height * newRangeY;
            return { xMin: newXMin, xMax: newXMin + newRangeX, yMin: newYMin, yMax: newYMin + newRangeY };
        });
    };

    const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>): void => {
        if (e.button !== 0) return;
        // Keep following the pointer when it leaves the canvas
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    // Pan with the mouse or one finger, pan and zoom with two fingers
    const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>): void => {
        if (!pointers.current.has(e.pointerId)) return;
        const [a, b = a] = pointers.current.values();
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [newA, newB = newA] = pointers.current.values();
        moveView(
            { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
            { x: (newA.x + newB.x) / 2, y: (newA.y + newB.y) / 2 },
            // Avoids dividing by 0 when there is only one finger
            (Math.hypot(a.x - b.x, a.y - b.y) || 1) / (Math.hypot(newA.x - newB.x, newA.y - newB.y) || 1)
        );
    };

    const handlePointerEnd = (e: PointerEvent<HTMLCanvasElement>): void => {
        pointers.current.delete(e.pointerId);
    };

    // Zoom with the mouse wheel. React's onWheel cannot prevent the page from scrolling, since it uses a passive listener
    useEffect(() => {
        const canvas = canvasRef.current;
        const handleWheel = (e: WheelEvent): void => {
            e.preventDefault();
            const mouse = { x: e.clientX, y: e.clientY };
            // Zoom factor (adjust as needed)
            if (e.deltaY !== 0) moveView(mouse, mouse, e.deltaY > 0 ? 1.2 : 0.8);
        };
        // Otherwise, Chrome sees a quick swipe as scrolling and ignores taps on the buttons for a moment afterwards
        const preventScrolling = (e: TouchEvent): void => { if (e.cancelable) e.preventDefault(); };
        canvas.addEventListener('wheel', handleWheel, { passive: false });
        canvas.addEventListener('touchmove', preventScrolling, { passive: false });
        return () => {
            canvas.removeEventListener('wheel', handleWheel);
            canvas.removeEventListener('touchmove', preventScrolling);
        };
    }, []);

    const copyLink = (): void => {
        navigator.clipboard.writeText(window.location.href);
        // Render a temporary "copied!" message for 1 second
        setCopySuccess(true);
        window.setTimeout(() => setCopySuccess(false), 1000);
    };

    return (
        <div className="fractal-container">
            <h1>Fractal explorer</h1>
            <Layout>
                <div className="fractal-controls">
                    <h2>Controls</h2>
                    <label htmlFor="resolution">Resolution: {resolution}x{resolution}</label><br/>
                    <input type="range" id="resolution" name="resolution" min="100" max="3000" step="50" style={{width: "100%"}} value={resolution} onChange={(e: ChangeEvent<HTMLInputElement>) => setResolution(Number.parseInt(e.target.value, 10))}/>
                    <br/>
                    <label htmlFor="iterations">Number of colors: {maxIterations}</label><br/>
                    <input type="range" id="iterations" name="iterations" min="1" max="512" style={{width: "100%"}} value={maxIterations} onChange={(e: ChangeEvent<HTMLInputElement>) => setMaxIterations(Number.parseInt(e.target.value, 10))}/>
                    <br/>
                    <label htmlFor="Function">z<sub>i+1</sub>= </label>
                    <input 
                        type="text" 
                        id="Function" 
                        value={localFunction}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setLocalFunction(e.target.value)}
                        placeholder="e.g., z^2 + c"
                        style={{ width: '40%', marginBottom: '10px', fontSize: '1em' }}
                    />
                    <br/>
                    {functionError && <p style={{ color: 'red' }}>{functionError}</p>}
                    <label htmlFor="shadeStart">Shade: </label>
                    <input type="color" id="shadeStart" name="shadeStart" value={shadeStart} onChange={(e: ChangeEvent<HTMLInputElement>) => {setShadeStart(e.target.value);}}/>
                    
                    <span style={{ margin: '0 1em' }}></span>
                    
                    <label htmlFor="shadeEnd"> Outer color: </label>
                    <input type="color" id="shadeEnd" name="shadeEnd" value={shadeEnd} onChange={(e: ChangeEvent<HTMLInputElement>) => {setShadeEnd(e.target.value);}}/>
                    
                    <span style={{ margin: '0 1em' }}></span>
                    
                    <label htmlFor="setColor">Inner color: </label>
                    <input type="color" id="setColor" name="setColor" value={setColor} onChange={(e: ChangeEvent<HTMLInputElement>) => {setSetColor(e.target.value);}}/>
                    <p>Drag to pan, scroll or pinch to zoom</p>

                    {(() => {
                        const rangeX = viewPosition.xMax - viewPosition.xMin;
                        const rangeY = viewPosition.yMax - viewPosition.yMin;
                        const calcPrecision = (range: number): number => {
                            // base of 4 significant digits (first non-zero + 3 digits), increase when zoomed in
                            const safeRange = Math.abs(range) > 0 ? Math.abs(range) : 1;
                            return Math.max(4, Math.ceil(-Math.log10(safeRange)) + 1);
                        };
                        const format = (v: number, range: number): string => {
                            const p = calcPrecision(range);
                            try { return Number(v).toPrecision(p); } catch { return String(v); }
                        };
                        return (
                            <p>
                                Showing {format(viewPosition.xMin, rangeX)} + {format(viewPosition.yMin, rangeY)}i
                                {' '}to{' '}
                                {format(viewPosition.xMax, rangeX)} + {format(viewPosition.yMax, rangeY)}i
                            </p>
                        );
                    })()}
                    <button onClick={copyLink} style={{ marginTop: '10px', padding: '3px 10px', fontSize: '1em' }}>Share this fractal 🔗</button>
                    {copySuccess && <span style={{ marginLeft: '10px', color: 'white' }}>✓ Link copied</span>}
                </div>
                
                <div className="fractal-section">
                    <h2>Viewer</h2>
                    {/* If the fractal is not rendering, it is probably because it is written incorrectly */}
                    {functionError && functionError !== noWebGLMessage && <p>Invalid recursive function. Only z, c, GLSL syntax and ^ are allowed</p>}
                    <Canvas
                        ref={canvasRef}
                        width={resolution}
                        height={resolution}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerEnd}
                        onPointerCancel={handlePointerEnd}
                    />
                </div>
            </Layout>
        </div>
    );
}

export default Fractals;
