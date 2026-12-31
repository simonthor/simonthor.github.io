import { useRef, useState, useEffect, MouseEvent, PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { Tooltip } from 'react-tooltip';
import styled from 'styled-components';

// Types for Feynman diagram elements
export type EdgeType = 'fermion' | 'gluon' | 'boson' | 'scalar';

export type Point = {
    x: number;
    y: number;
};

export type Edge = {
    id: string;
    type: EdgeType;
    start: Point;
    end: Point;
    showArrow: boolean;
};

export type TextBox = {
    id: string;
    position: Point;
    text: string;
};

type Tool = 'draw' | 'text' | 'select';

type Diagram = {
    edges: Edge[];
    textBoxes: TextBox[];
};


// Media query for phones and tablets, which have no keyboard for undo and delete, and for other narrow screens
const phone = '(max-width: 800px), (pointer: coarse)';

const Container = styled.div`
    display: flex;
    height: 100%;
    gap: 1rem;

    /* On phones, the drawing area fills the screen and everything else is on top of it */
    @media ${phone} {
        position: fixed;
        inset: 0;
        height: auto;
        z-index: 10;
    }
`;

const Sidebar = styled.div<{ $open: boolean }>`
    width: 250px;
    background: rgba(0, 15, 41, 0.8);
    padding: 1rem;
    border-radius: 8px;
    overflow-y: auto;

    /* On phones, this is a menu that is opened with the button in the toolbar */
    @media ${phone} {
        display: ${props => props.$open ? 'block' : 'none'};
        position: absolute;
        z-index: 2;
        inset: 0 auto 0 0;
        padding-top: 4rem;
        background: rgb(0, 15, 41);
        border-radius: 0;
        overscroll-behavior: contain;
    }
`;

// Covers the drawing area while the menu is open on phones, so that tapping next to the menu closes it
const MenuBackdrop = styled.div`
    display: none;

    @media ${phone} {
        display: block;
        position: absolute;
        z-index: 1;
        inset: 0;
        background: rgba(0, 0, 0, 0.4);
    }
`;

const PhoneToolbar = styled.div`
    display: none;

    @media ${phone} {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        position: absolute;
        z-index: 3;
        top: 0.5rem;
        left: 0.5rem;
    }

    & > button {
        width: auto;
        min-width: 44px;
        min-height: 44px;
        margin: 0;
        font-size: 1rem;
        text-transform: capitalize;
    }

    & > button:disabled {
        opacity: 0.4;
    }
`;

const PhoneOnly = styled.div`
    display: none;

    @media ${phone} {
        display: block;
    }
`;

const ToolSection = styled.div`
    margin-bottom: 1.5rem;
`;

const SectionTitle = styled.h3`
    color: #fff;
    font-size: 0.9rem;
    margin: 0 0 0.5rem 0;
    text-transform: uppercase;
    letter-spacing: 1px;
`;

const ToolButton = styled.button<{ $active?: boolean }>`
    width: 100%;
    padding: 0.75rem;
    margin: 0.25rem 0;
    background: ${props => props.$active ? '#0F79D0' : '#1a2332'};
    color: #fff;
    border: 1px solid ${props => props.$active ? '#0F79D0' : '#2b3544'};
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.85rem;
    transition: all 0.2s;
    
    &:hover {
        background: ${props => props.$active ? '#0c5fa0' : '#243142'};
        border-color: #0F79D0;
    }
`;

const ToggleButton = styled(ToolButton)`
    display: flex;
    align-items: center;
    justify-content: space-between;
`;

const CheckIcon = styled.span<{ $checked: boolean }>`
    width: 16px;
    height: 16px;
    border: 2px solid #fff;
    border-radius: 3px;
    background: ${props => props.$checked ? '#0F79D0' : 'transparent'};
    display: flex;
    align-items: center;
    justify-content: center;
    
    &:after {
        content: '✓';
        color: #fff;
        font-size: 12px;
        opacity: ${props => props.$checked ? 1 : 0};
    }
`;

const NumberControl = styled.div`
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
`;

const NumberInput = styled.input`
    width: 100%;
    box-sizing: border-box;
    padding: 0.5rem;
    background: #1a2332;
    color: #fff;
    border: 1px solid #2b3544;
    border-radius: 4px;
    font-size: 0.85rem;
`;

const ExportButton = styled.button`
    width: 100%;
    padding: 0.75rem;
    margin: 0.25rem 0;
    background: #1a5f3a;
    color: #fff;
    border: 1px solid #2b7544;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.85rem;
    transition: all 0.2s;
    
    &:hover {
        background: #246d47;
        border-color: #2b7544;
    }
`;

const CanvasContainer = styled.div`
    flex: 1;
    background: #fff;
    border-radius: 8px;
    position: relative;
    overflow: hidden;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    -webkit-user-select: none;
    user-select: none;
    /* Fingers draw and zoom in the diagram instead of moving the page */
    touch-action: none;

    @media ${phone} {
        border-radius: 0;
    }
`;

const Canvas = styled.canvas`
    display: block;
`;

const TextOverlay = styled.div`
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    transform-origin: 0 0;
`;

const MathTextBox = styled.div<{ $fontSize: number; $selected: boolean; $tool: Tool }>`
    position: absolute;
    font-size: ${props => props.$fontSize}px;
    pointer-events: ${props => props.$tool === 'draw' ? 'none' : 'all'};
    cursor: ${props => props.$tool === 'select' ? 'move' : 'text'};
    isolation: isolate;
    background: ${props => props.$selected ? 'rgba(15, 121, 208, 0.2)' : 'rgba(255, 255, 255, 0.7)'};
    padding: 2px 4px;
    border-radius: 2px;
    user-select: none;
    min-width: 20px;
    min-height: 20px;
    /* Don't wrap long labels at the right edge of the drawing area */
    width: max-content;
    color: #000;
    
    & p {
        color: #000;
        margin: 0;
        /* Let clicks through to the box so MathJax's own click handling (explorer, focus) does not interfere */
        pointer-events: none;
    }

    /* Invisible padding that enlarges the clickable area around the label */
    &::before {
        content: '';
        position: absolute;
        inset: -8px;
        z-index: -1;
    }
`;

const TextInput = styled.input`
    background: rgba(255, 255, 255, 0.9);
    border: 2px solid #0F79D0;
    color: #000;
    font-family: inherit;
    /* Safari on iPhones zooms in on the page when editing smaller text */
    font-size: max(16px, 1em);
    transform-origin: 0 0;
    outline: none;
    width: 200px;
    padding: 4px;
    border-radius: 2px;
`;

/**
 * Interactive Feynman diagram editor component with canvas-based edge rendering,
 * draggable MathJax text labels, grid snapping, keyboard deletion, and SVG export.
 *
 * @remarks
 * Supports three editing modes: drawing particle edges, adding/editing text, and selecting elements to move
 * (by dragging or with the arrow keys) or delete them. Several elements can be selected by holding ctrl.
 * Edges snap to a coarse grid and text to a finer one. Empty text boxes are removed as soon as editing ends.
 * Changes can be undone with ctrl+z and redone with ctrl+y (or ctrl+shift+z).
 * On touch screens, one finger does the same as the mouse and two fingers move and zoom the diagram. On phones, the
 * settings are in a menu, and buttons replace the keyboard shortcuts for undo, redo and delete.
 * Edge styles include fermion (solid), gluon (spiral), boson (wave), and scalar (dashed), with optional arrows.
 * Exported SVG output includes both edge geometry and the MathJax-rendered text, placed as in the editor.
 *
 * For the associated action button, hovering should display a tooltip with help text
 * explaining what the button does (for example: “Export the current diagram as an SVG file”).
 */
const FeynmanDiagram = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [edges, setEdges] = useState<Edge[]>([]);
    const [textBoxes, setTextBoxes] = useState<TextBox[]>([]);
    const [currentTool, setCurrentTool] = useState<Tool>('draw');
    const [selectedEdgeType, setSelectedEdgeType] = useState<EdgeType>('fermion');
    const [showArrow, setShowArrow] = useState(false);
    const [fontSize, setFontSize] = useState(16);
    const [lineWidth, setLineWidth] = useState(2);
    const [isDrawing, setIsDrawing] = useState(false);
    const [startPoint, setStartPoint] = useState<Point | null>(null);
    // Snapped mouse position while drawing, used to preview the edge being drawn
    const [endPoint, setEndPoint] = useState<Point | null>(null);
    // Ids of the selected edges and text boxes
    const [selection, setSelection] = useState<string[]>([]);
    const [hoveringEdge, setHoveringEdge] = useState(false);
    const [editingText, setEditingText] = useState<string | null>(null);
    // Size of the drawing area, which changes with the window
    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
    // The point (x, y) of the diagram is at the pixel (view.x + x * view.zoom, view.y + y * view.zoom) of the drawing area
    const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
    const [menuOpen, setMenuOpen] = useState(false);
    const overlayRef = useRef<HTMLDivElement>(null);
    // Positions of the fingers on the drawing area
    const fingers = useRef(new Map<number, Point>());
    // Previous and undone diagram states for undo and redo
    const undoStack = useRef<Diagram[]>([]);
    const redoStack = useRef<Diagram[]>([]);
    // The diagram before the text box currently being edited was changed, so that the edit can be undone
    const editStartRef = useRef<{ id: string; diagram: Diagram } | null>(null);
    // Mouse (or finger) position and zoom at the start of a drag, the snapped distance the elements have been moved so far
    // and the diagram before the drag started
    const dragRef = useRef<{ ids: string[]; gridSize: number; mouse: Point; zoom: number; moved: Point; before: Diagram } | null>(null);

    const GRID_SIZE = 50; // Grid spacing for edges in pixels
    const TEXT_GRID_SIZE = 10; // Finer grid spacing for text in pixels
    const EDGE_HIT_THRESHOLD = 15; // Max distance in pixels from an edge that still counts as clicking it
    const MIN_ZOOM = 0.25;
    const MAX_ZOOM = 4;

    // Snap coordinate to grid
    const snapToGrid = (value: number, gridSize: number = GRID_SIZE): number => {
        return Math.round(value / gridSize) * gridSize;
    };

    // The point of the diagram under the mouse or finger
    const toDiagram = (e: MouseEvent): Point => {
        const rect = canvasRef.current.getBoundingClientRect();
        return { x: (e.clientX - rect.left - view.x) / view.zoom, y: (e.clientY - rect.top - view.y) / view.zoom };
    };

    // Save the diagram as it was before a change, so that the change can be undone
    const recordHistory = (diagram: Diagram = { edges, textBoxes }) => {
        undoStack.current.push(diagram);
        redoStack.current = [];
    };

    const undoOrRedo = (redo: boolean) => {
        const [from, to] = redo ? [redoStack.current, undoStack.current] : [undoStack.current, redoStack.current];
        const diagram = from.pop();
        if (!diagram) return;
        to.push({ edges, textBoxes });
        setEdges(diagram.edges);
        setTextBoxes(diagram.textBoxes);
        setSelection([]);
    };

    const deleteSelection = () => {
        recordHistory();
        setEdges(edges.filter(edge => !selection.includes(edge.id)));
        setTextBoxes(textBoxes.filter(tb => !selection.includes(tb.id)));
        setSelection([]);
    };

    const stopDrawing = () => {
        setIsDrawing(false);
        setStartPoint(null);
        setEndPoint(null);
    };

    const moveElements = (ids: string[], dx: number, dy: number) => {
        if (dx === 0 && dy === 0) return;
        const move = (p: Point) => ({ x: p.x + dx, y: p.y + dy });
        setEdges(edges => edges.map(edge => ids.includes(edge.id) ? { ...edge, start: move(edge.start), end: move(edge.end) } : edge));
        setTextBoxes(boxes => boxes.map(tb => ids.includes(tb.id) ? { ...tb, position: move(tb.position) } : tb));
    };

    // Edges must stay on the edge grid, so a selection containing an edge moves on it
    const selectionGridSize = (ids: string[]) => edges.some(edge => ids.includes(edge.id)) ? GRID_SIZE : TEXT_GRID_SIZE;

    // Select the clicked element (or toggle it if ctrl is held) and start dragging the selection
    const handleElementPointerDown = (e: PointerEvent, id: string) => {
        if (e.button !== 0 || fingers.current.size > 1) return;
        const multiSelect = e.ctrlKey || e.metaKey;
        if (multiSelect && selection.includes(id)) {
            setSelection(selection.filter(selectedId => selectedId !== id));
            return;
        }
        // Clicking an already selected element drags the whole selection
        const ids = multiSelect ? [...selection, id] : selection.includes(id) ? selection : [id];
        setSelection(ids);
        dragRef.current = {
            ids,
            gridSize: selectionGridSize(ids),
            mouse: { x: e.clientX, y: e.clientY },
            zoom: view.zoom,
            moved: { x: 0, y: 0 },
            before: { edges, textBoxes }
        };
    };

    // Dragging is tracked on the window so that it keeps working when the cursor leaves the element or canvas
    useEffect(() => {
        const handlePointerMove = (e: globalThis.PointerEvent) => {
            const drag = dragRef.current;
            if (!drag) return;
            const x = snapToGrid((e.clientX - drag.mouse.x) / drag.zoom, drag.gridSize);
            const y = snapToGrid((e.clientY - drag.mouse.y) / drag.zoom, drag.gridSize);
            moveElements(drag.ids, x - drag.moved.x, y - drag.moved.y);
            drag.moved = { x, y };
        };
        const handlePointerEnd = (e: globalThis.PointerEvent) => {
            fingers.current.delete(e.pointerId);
            const drag = dragRef.current;
            if (drag && (drag.moved.x !== 0 || drag.moved.y !== 0)) recordHistory(drag.before);
            dragRef.current = null;
        };

        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerEnd);
        window.addEventListener('pointercancel', handlePointerEnd);
        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerEnd);
            window.removeEventListener('pointercancel', handlePointerEnd);
        };
    }, []);

    // Undo and redo changes, and delete, move or deselect the selected elements with the keyboard
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Don't interfere with typing in the text or font size inputs
            if (e.target instanceof HTMLInputElement) return;

            const key = e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
                e.preventDefault();
                undoOrRedo(key === 'y' || e.shiftKey);
                return;
            }

            if (selection.length === 0) return;
            if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                deleteSelection();
            } else if (e.key === 'Escape') {
                setSelection([]);
            } else if (e.key.startsWith('Arrow')) {
                e.preventDefault();
                // Text moves on the finer grid unless shift is held
                const step = e.shiftKey ? GRID_SIZE : selectionGridSize(selection);
                const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
                const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
                recordHistory();
                moveElements(selection, dx, dy);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selection, edges, textBoxes]);

    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => {
            setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        });
        observer.observe(canvasRef.current.parentElement);
        return () => observer.disconnect();
    }, []);

    // Otherwise, Chrome sees a quick swipe as scrolling and ignores taps on the buttons for a moment afterwards.
    // Adding text needs clicks on the drawing area, which this could prevent if the finger moves a bit.
    useEffect(() => {
        if (currentTool === 'text') return;
        const container = canvasRef.current.parentElement;
        const preventScrolling = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
        container.addEventListener('touchmove', preventScrolling, { passive: false });
        return () => container.removeEventListener('touchmove', preventScrolling);
    }, [currentTool]);

    // Initialize canvas
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const container = canvas.parentElement;
        if (!container) return;

        // One canvas pixel per pixel of the screen, so that the lines are sharp on phones and other high-resolution screens
        canvas.width = container.clientWidth * window.devicePixelRatio;
        canvas.height = container.clientHeight * window.devicePixelRatio;
        canvas.style.width = `${container.clientWidth}px`;
        canvas.style.height = `${container.clientHeight}px`;

        drawDiagram(container.clientWidth, container.clientHeight);
    }, [edges, selection, startPoint, endPoint, selectedEdgeType, showArrow, lineWidth, containerSize, view]);

    // Text is only (re)rendered as math when editing of a text box ends or when undo/redo changes the text
    const textKey = textBoxes.map(tb => tb.id + tb.text).join('\n');
    useEffect(() => {
        // If MathJax has not loaded yet, it renders the math on the page by itself when it has
        if(window.MathJax?.typesetPromise && overlayRef.current){
            const overlay = overlayRef.current;
            // Use requestAnimationFrame to ensure DOM is updated
            requestAnimationFrame(() => {
                window.MathJax.typesetPromise([overlay]).catch((err: Error) => console.error('MathJax typeset error:', err));
            });
        }
    }, [editingText, textKey]);

    // Draw the diagram in a drawing area of the given size
    const drawDiagram = (width: number, height: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const scale = window.devicePixelRatio;
        ctx.setTransform(scale * view.zoom, 0, 0, scale * view.zoom, scale * view.x, scale * view.y);

        // Draw grid
        drawGrid(ctx, width, height);

        // Draw edges
        edges.forEach(edge => {
            drawEdge(ctx, edge);
        });

        // Preview the edge being drawn
        if (isDrawing && startPoint && endPoint && (startPoint.x !== endPoint.x || startPoint.y !== endPoint.y)) {
            ctx.globalAlpha = 0.5;
            drawEdge(ctx, { id: 'preview', type: selectedEdgeType, start: startPoint, end: endPoint, showArrow });
            ctx.globalAlpha = 1;
        }
    };

    const drawGrid = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
        // The visible part of the diagram, starting at the last grid lines before it
        const left = Math.floor(-view.x / view.zoom / GRID_SIZE) * GRID_SIZE;
        const top = Math.floor(-view.y / view.zoom / GRID_SIZE) * GRID_SIZE;
        const right = (width - view.x) / view.zoom;
        const bottom = (height - view.y) / view.zoom;

        // The grid lines and points have the same thickness on the screen at every zoom
        ctx.strokeStyle = '#e0e0e0';
        ctx.lineWidth = 0.5 / view.zoom;

        // Draw vertical lines
        for (let x = left; x <= right; x += GRID_SIZE) {
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, bottom);
            ctx.stroke();
        }

        // Draw horizontal lines
        for (let y = top; y <= bottom; y += GRID_SIZE) {
            ctx.beginPath();
            ctx.moveTo(left, y);
            ctx.lineTo(right, y);
            ctx.stroke();
        }

        // Draw grid points
        ctx.fillStyle = '#bbb';
        for (let x = left; x <= right; x += GRID_SIZE) {
            for (let y = top; y <= bottom; y += GRID_SIZE) {
                ctx.beginPath();
                ctx.arc(x, y, 2 / view.zoom, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    };

    const drawEdge = (ctx: CanvasRenderingContext2D, edge: Edge) => {
        // Highlight selected edge
        const isSelected = selection.includes(edge.id);
        ctx.strokeStyle = isSelected ? '#0066cc' : '#000';
        ctx.lineWidth = isSelected ? lineWidth + 1 : lineWidth;
        ctx.lineCap = 'round';

        switch (edge.type) {
            case 'fermion':
                drawFermionLine(ctx, edge);
                break;
            case 'gluon':
            case 'boson':
                drawCurvedLine(ctx, edge);
                break;
            case 'scalar':
                drawScalarLine(ctx, edge);
                break;
        }

        if (edge.showArrow) {
            drawArrow(ctx, edge);
        }
    };

    const drawFermionLine = (ctx: CanvasRenderingContext2D, edge: Edge) => {
        ctx.beginPath();
        ctx.moveTo(edge.start.x, edge.start.y);
        ctx.lineTo(edge.end.x, edge.end.y);
        ctx.stroke();
    };

    // The points of the wave or spiral of a boson or gluon edge, which starts and ends exactly at the ends of the edge
    const curvePoints = (edge: Edge): Point[] => {
        const dx = edge.end.x - edge.start.x;
        const dy = edge.end.y - edge.start.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Unit vector along the line. The perpendicular one is (-uy, ux)
        const ux = dx / distance;
        const uy = dy / distance;

        const loopRadius = 6; // Radius of the loops of a gluon
        const loopDepth = loopRadius * 0.8; // Half the size of a loop along the line, creates the look of a 3D spring
        // A gluon advances about 10 pixels per loop. The extra half loop makes it start at the back of the first loop
        // and end at the front of the last one
        const numLoops = Math.max(1, Math.round((distance - 2 * loopDepth) / 10 - 0.5)) + 0.5;
        const amplitude = 10; // Height of the waves of a boson
        // A whole number of half waves of about 10 pixels, so that the wave is back at the line where it ends
        const numHalfWaves = Math.max(1, Math.round(distance / 10));

        const segments = edge.type === 'gluon' ? numLoops * 16 : numHalfWaves * 10;
        return Array.from({ length: segments + 1 }, (_, i) => {
            const t = i / segments;
            // Distances from the start along the line and from the line to its side
            let along = t * distance;
            let across = amplitude * Math.sin(t * numHalfWaves * Math.PI);
            if (edge.type === 'gluon') {
                const angle = Math.PI + t * numLoops * Math.PI * 2;
                along = loopDepth + t * (distance - 2 * loopDepth) + loopDepth * Math.cos(angle);
                across = loopRadius * Math.sin(angle);
            }
            return {
                x: edge.start.x + ux * along - uy * across,
                y: edge.start.y + uy * along + ux * across
            };
        });
    };

    const drawCurvedLine = (ctx: CanvasRenderingContext2D, edge: Edge) => {
        ctx.lineJoin = 'round';
        ctx.beginPath();
        curvePoints(edge).forEach(({ x, y }) => ctx.lineTo(x, y));
        ctx.stroke();
    };

    // Length of the dashes and gaps in pixels
    const dashPattern = (edge: Edge): number[] => {
        const dash = 10;
        // The round line ends make the visible gap one line thickness shorter
        const gap = Math.max(5, 2 * lineWidth + 1);
        // Scaled so that the line both starts and ends with a whole dash
        const distance = Math.hypot(edge.end.x - edge.start.x, edge.end.y - edge.start.y);
        const numGaps = Math.max(1, Math.round((distance - dash) / (dash + gap)));
        const scale = distance / (numGaps * (dash + gap) + dash);
        return [dash * scale, gap * scale];
    };

    const drawScalarLine = (ctx: CanvasRenderingContext2D, edge: Edge) => {
        ctx.setLineDash(dashPattern(edge));
        ctx.beginPath();
        ctx.moveTo(edge.start.x, edge.start.y);
        ctx.lineTo(edge.end.x, edge.end.y);
        ctx.stroke();
        ctx.setLineDash([]);
    };

    // The corners of the arrowhead in the middle of the edge, which grows with the line thickness
    const arrowPoints = (edge: Edge): Point[] => {
        const midX = (edge.start.x + edge.end.x) / 2;
        const midY = (edge.start.y + edge.end.y) / 2;
        const angle = Math.atan2(edge.end.y - edge.start.y, edge.end.x - edge.start.x);
        const arrowSize = Math.max(10, 6 + 2 * lineWidth);
        return [
            { x: midX, y: midY },
            { x: midX - arrowSize * Math.cos(angle - Math.PI / 6), y: midY - arrowSize * Math.sin(angle - Math.PI / 6) },
            { x: midX - arrowSize * Math.cos(angle + Math.PI / 6), y: midY - arrowSize * Math.sin(angle + Math.PI / 6) }
        ];
    };

    const drawArrow = (ctx: CanvasRenderingContext2D, edge: Edge) => {
        ctx.fillStyle = '#000';
        ctx.beginPath();
        arrowPoints(edge).forEach(({ x, y }) => ctx.lineTo(x, y));
        ctx.closePath();
        ctx.fill();
    };

    // Two fingers move and zoom the diagram
    const handleFingerDown = (e: PointerEvent) => {
        if (e.pointerType !== 'touch') return;
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.current.size < 2) return;
        // The first finger may already have started to draw or move something
        stopDrawing();
        const drag = dragRef.current;
        if (drag) moveElements(drag.ids, -drag.moved.x, -drag.moved.y);
        dragRef.current = null;
    };

    const handleFingerMove = (e: PointerEvent) => {
        if (!fingers.current.has(e.pointerId)) return;
        const [a, b] = fingers.current.values();
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [newA, newB] = fingers.current.values();
        if (!b) return;

        const rect = canvasRef.current.getBoundingClientRect();
        const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const newDistance = Math.hypot(newA.x - newB.x, newA.y - newB.y) || 1;
        setView(({ x, y, zoom }) => {
            const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * newDistance / distance));
            // The point of the diagram between the fingers stays between them
            return {
                x: (newA.x + newB.x) / 2 - rect.left - ((a.x + b.x) / 2 - rect.left - x) * newZoom / zoom,
                y: (newA.y + newB.y) / 2 - rect.top - ((a.y + b.y) / 2 - rect.top - y) * newZoom / zoom,
                zoom: newZoom
            };
        });
    };

    const handleCanvasPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
        if (e.button !== 0 || fingers.current.size > 1) return;

        const { x, y } = toDiagram(e);
        if (currentTool === 'draw') {
            const point = { x: snapToGrid(x), y: snapToGrid(y) };
            setIsDrawing(true);
            setStartPoint(point);
            setEndPoint(point);
        } else if (currentTool === 'select') {
            // Text boxes are handled by the overlay, so only edges can be clicked here
            const clickedEdge = findEdgeAt(x, y);
            if (clickedEdge) {
                handleElementPointerDown(e, clickedEdge.id);
            } else if (!e.ctrlKey && !e.metaKey) {
                setSelection([]);
            }
        }
    };

    // Text is added on click and not already when pressing down, since that may be the start of zooming with two fingers.
    // Phones also only open the keyboard after a click.
    const handleCanvasClick = (e: MouseEvent<HTMLCanvasElement>) => {
        if (currentTool !== 'text') return;
        // The text box that was edited before may not have lost the focus
        if (editingText) finishEditing(editingText);
        const { x, y } = toDiagram(e);
        const newTextBox: TextBox = {
            id: `text-${Date.now()}`,
            position: { x: snapToGrid(x, TEXT_GRID_SIZE), y: snapToGrid(y, TEXT_GRID_SIZE) },
            text: ''
        };
        setTextBoxes(boxes => [...boxes, newTextBox]);
        // The diagram to return to on undo excludes the previous text box if it was empty and thus removed
        startEditing(newTextBox.id, { edges, textBoxes: textBoxes.filter(tb => tb.text.trim() !== '') });
    };

    const handleCanvasPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
        const { x, y } = toDiagram(e);
        if (currentTool === 'draw' && isDrawing) {
            setEndPoint({ x: snapToGrid(x), y: snapToGrid(y) });
        } else if (currentTool === 'select' && !dragRef.current) {
            setHoveringEdge(findEdgeAt(x, y) !== null);
        }
    };

    const handleCanvasPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
        if (currentTool === 'draw' && isDrawing && startPoint) {
            const point = toDiagram(e);
            const end = { x: snapToGrid(point.x), y: snapToGrid(point.y) };
            // Ignore clicks that would create an edge of zero length
            if (end.x !== startPoint.x || end.y !== startPoint.y) {
                const newEdge: Edge = {
                    id: `edge-${Date.now()}`,
                    type: selectedEdgeType,
                    start: startPoint,
                    end,
                    showArrow
                };
                recordHistory();
                setEdges([...edges, newEdge]);
            }
            stopDrawing();
        }
    };

    // Returns the edge closest to the given point, if any is within the hit threshold
    const findEdgeAt = (x: number, y: number): Edge | null => {
        let closestEdge: Edge | null = null;
        let closestDist = EDGE_HIT_THRESHOLD / view.zoom;
        for (const edge of edges) {
            const dist = distanceToLineSegment(x, y, edge.start, edge.end);
            if (dist < closestDist) {
                closestEdge = edge;
                closestDist = dist;
            }
        }
        return closestEdge;
    };

    const distanceToLineSegment = (px: number, py: number, p1: Point, p2: Point): number => {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const lengthSquared = dx * dx + dy * dy;
        
        if (lengthSquared === 0) {
            return Math.sqrt((px - p1.x) ** 2 + (py - p1.y) ** 2);
        }
        
        let t = ((px - p1.x) * dx + (py - p1.y) * dy) / lengthSquared;
        t = Math.max(0, Math.min(1, t));
        
        const nearestX = p1.x + t * dx;
        const nearestY = p1.y + t * dy;
        
        return Math.sqrt((px - nearestX) ** 2 + (py - nearestY) ** 2);
    };

    const updateTextBox = (id: string, text: string) => {
        setTextBoxes(textBoxes.map(tb =>
            tb.id === id ? { ...tb, text } : tb
        ));
    };

    const startEditing = (id: string, diagram: Diagram = { edges, textBoxes }) => {
        editStartRef.current = { id, diagram };
        setEditingText(id);
    };

    // Stop editing a text box, remove it if it is empty and make the edit undoable if the text changed
    const finishEditing = (id: string) => {
        // Another text box may already be in edit mode, e.g. when a new one was created by clicking elsewhere
        setEditingText(current => current === id ? null : current);
        setTextBoxes(boxes => boxes.filter(tb => tb.id !== id || tb.text.trim() !== ''));

        // The edit may already have been finished, e.g. by both pressing enter and the resulting blur
        const editStart = editStartRef.current;
        if (editStart?.id !== id) return;
        editStartRef.current = null;
        const oldText = editStart.diagram.textBoxes.find(tb => tb.id === id)?.text ?? '';
        const newText = textBoxes.find(tb => tb.id === id)?.text ?? '';
        // Empty text boxes are removed, so an empty new text means that there is no text box
        if (oldText !== (newText.trim() ? newText : '')) recordHistory(editStart.diagram);
    };

    const switchTool = (tool: Tool) => {
        setCurrentTool(tool);
        setSelection([]);
        setHoveringEdge(false);
    };

    const exportToSVG = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Calculate bounding box of all content
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        
        // Calculate bounds from edges
        edges.forEach(edge => {
            minX = Math.min(minX, edge.start.x, edge.end.x);
            minY = Math.min(minY, edge.start.y, edge.end.y);
            maxX = Math.max(maxX, edge.start.x, edge.end.x);
            maxY = Math.max(maxY, edge.start.y, edge.end.y);
        });
        
        // Use the math exactly as MathJax rendered it in the editor, so that the text ends up at the same position
        const canvasRect = canvas.getBoundingClientRect();
        const mathSvgs = Array.from(overlayRef.current?.querySelectorAll('mjx-container > svg') ?? []).map(svg => {
            const rect = svg.getBoundingClientRect();
            return {
                svg,
                x: (rect.left - canvasRect.left - view.x) / view.zoom,
                y: (rect.top - canvasRect.top - view.y) / view.zoom,
                width: rect.width / view.zoom,
                height: rect.height / view.zoom
            };
        });
        mathSvgs.forEach(({ x, y, width, height }) => {
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x + width);
            maxY = Math.max(maxY, y + height);
        });
        
        // If no content, use the size of the drawing area
        if (!isFinite(minX)) {
            minX = 0; minY = 0;
            maxX = containerSize.width;
            maxY = containerSize.height;
        }
        
        // Add padding, in units of pixels
        const padding = 20;
        minX -= padding;
        minY -= padding;
        maxX += padding;
        maxY += padding;
        
        const width = maxX - minX;
        const height = maxY - minY;

        // Create SVG element with viewBox for proper coordinate system
        let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" encoding="UTF-8" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">`;

        // Add edges
        edges.forEach(edge => {
            svgContent += edgeToSVG(edge);
        });
        
        const svgCss = [
            'svg a{fill:blue;stroke:blue}',
            '[data-mml-node="merror"]>g{fill:red;stroke:red}',
            '[data-mml-node="merror"]>rect[data-background]{fill:yellow;stroke:none}',
            '[data-frame],[data-line]{stroke-width:70px;fill:none}',
            '.mjx-dashed{stroke-dasharray:140}',
            '.mjx-dotted{stroke-linecap:round;stroke-dasharray:0,140}',
            'use[data-c]{stroke-width:3px}'
        ].join('');
        svgContent += `<defs><style>${svgCss}</style></defs>`;

        // Add text as nested SVGs placed at the same pixel position and size as in the editor
        mathSvgs.forEach(({ svg, x, y, width, height }) => {
            const clone = svg.cloneNode(true) as SVGSVGElement;
            clone.setAttribute('x', `${x}`);
            clone.setAttribute('y', `${y}`);
            clone.setAttribute('width', `${width}`);
            clone.setAttribute('height', `${height}`);
            // currentColor refers to the page's text color, which does not exist outside of it
            const g = clone.querySelector('g');
            g?.setAttribute('stroke', 'black');
            g?.setAttribute('fill', 'black');
            svgContent += new XMLSerializer().serializeToString(clone);
        });

        svgContent += '</svg>';

        // Download
        const blob = new Blob([svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'feynman-diagram.svg';
        link.click();
        URL.revokeObjectURL(url);
    };

    const edgeToSVG = (edge: Edge): string => {
        let svg = '';
        
        if (edge.type === 'fermion') {
            svg = `<line x1="${edge.start.x}" y1="${edge.start.y}" x2="${edge.end.x}" y2="${edge.end.y}" stroke="black" stroke-width="${lineWidth}" stroke-linecap="round"/>`;
        } else if (edge.type === 'scalar') {
            svg = `<line x1="${edge.start.x}" y1="${edge.start.y}" x2="${edge.end.x}" y2="${edge.end.y}" stroke="black" stroke-width="${lineWidth}" stroke-dasharray="${dashPattern(edge)}" stroke-linecap="round"/>`;
        } else {
            const points = curvePoints(edge).map(({ x, y }) => `${x},${y}`).join(' ');
            svg = `<polyline points="${points}" fill="none" stroke="black" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        
        if (edge.showArrow) {
            const points = arrowPoints(edge).map(({ x, y }) => `${x},${y}`).join(' ');
            svg += `<polygon points="${points}" fill="black"/>`;
        }
        
        return svg;
    };

    return (
        <>
            <h1>Feynman Diagram Editor</h1>
            
            <Container>
                <PhoneToolbar>
                    {/* Shows what one finger currently does */}
                    <ToolButton aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                        ☰ {currentTool === 'draw' ? selectedEdgeType : currentTool}
                    </ToolButton>
                    <ToolButton onClick={() => undoOrRedo(false)}>Undo</ToolButton>
                    <ToolButton onClick={() => undoOrRedo(true)}>Redo</ToolButton>
                    <ToolButton disabled={selection.length === 0} onClick={deleteSelection}>Delete</ToolButton>
                </PhoneToolbar>
                {menuOpen && <MenuBackdrop onClick={() => setMenuOpen(false)} />}
                <Sidebar $open={menuOpen}>
                    <ToolSection>
                        <SectionTitle>Tool</SectionTitle>
                        <ToolButton
                            $active={currentTool === 'draw'}
                            onClick={() => switchTool('draw')}
                        >
                            Draw Edge
                        </ToolButton>
                        <ToolButton
                            $active={currentTool === 'text'}
                            onClick={() => switchTool('text')}
                        >
                            Add Text
                        </ToolButton>
                        <ToolButton
                            $active={currentTool === 'select'}
                            onClick={() => switchTool('select')}
                            id="select-button"
                            data-tooltip-id="select-tooltip"
                            data-tooltip-place="bottom"
                            data-tooltip-html="Click on an edge or text to select it, then drag it or use the arrow keys to move it (hold shift to move text in larger steps).<br/>Hold ctrl while clicking to select several objects.<br/>Press delete or backspace to delete the selected objects, or escape to deselect them.<br/>Double-click on text to edit it.<br/>Press ctrl+z to undo and ctrl+y to redo."
                        >
                            Select / Move / Delete
                        </ToolButton>
                        <Tooltip
                            id="select-tooltip"
                            place="bottom"
                            variant="dark"
                            positionStrategy="fixed"
                            style={{ zIndex: 9999 }}
                        />
                    </ToolSection>

                    {currentTool === 'draw' && (
                        <>
                            <ToolSection>
                                <SectionTitle>Edge Type</SectionTitle>
                                <ToolButton
                                    $active={selectedEdgeType === 'fermion'}
                                    onClick={() => setSelectedEdgeType('fermion')}
                                >
                                    Fermion (Line)
                                </ToolButton>
                                <ToolButton
                                    $active={selectedEdgeType === 'gluon'}
                                    onClick={() => setSelectedEdgeType('gluon')}
                                >
                                    Gluon (Spiral)
                                </ToolButton>
                                <ToolButton
                                    $active={selectedEdgeType === 'boson'}
                                    onClick={() => setSelectedEdgeType('boson')}
                                >
                                    Electroweak Boson (Wave)
                                </ToolButton>
                                <ToolButton
                                    $active={selectedEdgeType === 'scalar'}
                                    onClick={() => setSelectedEdgeType('scalar')}
                                >
                                    Scalar Boson (Dashed)
                                </ToolButton>
                            </ToolSection>

                            <ToolSection>
                                <SectionTitle>Options</SectionTitle>
                                <ToggleButton onClick={() => setShowArrow(!showArrow)}>
                                    <span>Show Arrow</span>
                                    <CheckIcon $checked={showArrow} />
                                </ToggleButton>
                            </ToolSection>
                        </>
                    )}

                    <ToolSection>
                        <SectionTitle>
                            Font Size
                        </SectionTitle>
                        <NumberControl>
                            <NumberInput
                                type="number"
                                min="8"
                                max="48"
                                defaultValue={fontSize}
                                // The value is empty if the text is not a number, then the last valid size is kept
                                onChange={(e) => {
                                    if (e.target.value) setFontSize(Math.min(48, Math.max(8, Number(e.target.value))));
                                }}
                                onBlur={(e) => { e.target.value = String(fontSize); }}
                            />
                        </NumberControl>
                    </ToolSection>

                    <ToolSection>
                        <SectionTitle>
                            Line Thickness
                        </SectionTitle>
                        <NumberControl>
                            <NumberInput
                                type="number"
                                min="1"
                                max="10"
                                defaultValue={lineWidth}
                                // The value is empty if the text is not a number, then the last valid thickness is kept
                                onChange={(e) => {
                                    if (e.target.value) setLineWidth(Math.min(10, Math.max(1, Number(e.target.value))));
                                }}
                                onBlur={(e) => { e.target.value = String(lineWidth); }}
                            />
                        </NumberControl>
                    </ToolSection>

                    <ToolSection>
                        <ExportButton onClick={exportToSVG}>
                            Export to SVG
                        </ExportButton>
                    </ToolSection>

                    <PhoneOnly>
                        <p>Move and zoom with two fingers. To edit a text, choose Add Text and tap it.</p>
                        {/* The drawing area covers the links to the other pages */}
                        <Link to="/">← Back to the website</Link>
                    </PhoneOnly>
                </Sidebar>

                <CanvasContainer onPointerDownCapture={handleFingerDown} onPointerMoveCapture={handleFingerMove}>
                    <Canvas
                        ref={canvasRef}
                        style={{ cursor: currentTool !== 'select' ? 'crosshair' : hoveringEdge ? 'move' : 'default' }}
                        onPointerDown={handleCanvasPointerDown}
                        onPointerMove={handleCanvasPointerMove}
                        onPointerUp={handleCanvasPointerUp}
                        onClick={handleCanvasClick}
                        // Cancel the edge being drawn, since the mouse may be released outside of the canvas
                        onPointerLeave={stopDrawing}
                    />
                    <TextOverlay ref={overlayRef} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
                        {textBoxes.map(textBox => (
                            <MathTextBox
                                key={textBox.id}
                                style={{ left: textBox.position.x, top: textBox.position.y }}
                                $fontSize={fontSize}
                                $selected={selection.includes(textBox.id)}
                                $tool={currentTool}
                                onPointerDown={(e) => {
                                    if (currentTool === 'select' && editingText !== textBox.id) {
                                        handleElementPointerDown(e, textBox.id);
                                    }
                                }}
                                onClick={() => {
                                    if (currentTool === 'text' && editingText !== textBox.id) {
                                        startEditing(textBox.id);
                                    }
                                }}
                                onDoubleClick={() => {
                                    if (currentTool === 'select') {
                                        setSelection([]);
                                        startEditing(textBox.id);
                                    }
                                }}
                            >
                                {editingText === textBox.id ? (
                                    <TextInput
                                        autoFocus
                                        value={textBox.text}
                                        placeholder="Enter LaTeX (e.g., E = mc^2 or \nu)"
                                        onChange={(e) => updateTextBox(textBox.id, e.target.value)}
                                        onBlur={() => finishEditing(textBox.id)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === 'Escape') {
                                                finishEditing(textBox.id);
                                            }
                                            e.stopPropagation();
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                        // Same size at every zoom, and moved to the left if it would not fit in the drawing area
                                        style={{
                                            transform: `scale(${1 / view.zoom}) translateX(${Math.min(0, containerSize.width - 225 - view.x - textBox.position.x * view.zoom)}px)`
                                        }}
                                    />
                                ) : textBox.text ? (
                                    // Keyed by the text so that a new element is typeset when undo/redo changes it,
                                    // since MathJax replaces the text node that React would otherwise update
                                    // Text that marks its math with $ by itself is wrapped in \text, so that it stays one math object
                                    <p key={textBox.text} className="mathjax-content">
                                        {textBox.text.includes('$') ? `$\\text{${textBox.text}}$` : `$${textBox.text}$`}
                                    </p>
                                ) : <></>}
                            </MathTextBox>
                        ))}
                    </TextOverlay>
                </CanvasContainer>
            </Container>
        </>
    );
};

export default FeynmanDiagram;
