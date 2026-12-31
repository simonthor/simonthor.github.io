import styled, {css, keyframes} from 'styled-components';
import {Link} from 'react-router-dom';
import {Tooltip} from 'react-tooltip';
import type {PlanetData} from '../types';

const ROTATION_CONSTANT = 0.05;

// The orbit radius is set as the font size (1em), because Firefox does not update vmin or variables in vmin
// inside of a running animation when the window is resized
const orbit = keyframes`
    from {
        transform: rotate(0deg) translateX(1em) rotate(0deg);
    }
    to {
        transform: rotate(360deg) translateX(1em) rotate(-360deg);
    }
`;

const PlanetLink = styled(Link)<{$height: number; $width: number; $image: string; $radius?: number}>`
    display: inline-block;
    text-align: center;
    color: white;
    height: ${({$height}) => $height}rem; width: ${({$width}) => $width}rem; line-height: ${({$height}) => $height}rem;
    background-image: url("/images/${({$image}) => $image}.svg");
    background-size: cover;

    /* Having an orbit radius implies that the planet should be moving */
    ${({$height, $width, $radius}) => typeof $radius === 'number' ? css`
        position: fixed;
        margin-top: ${-$height / 2}rem; margin-left: ${-$width / 2}rem;
        top: 50%; left: 50%;
        /* The radius is in percent of half the shortest side of the window */
        font-size: ${$radius / 2}vmin;
        /* Kepler's law: https://sv.wikipedia.org/wiki/Keplers_lagar */
        animation: ${orbit} ${Math.floor(Math.sqrt(Math.pow($radius, 3) * ROTATION_CONSTANT))}s linear infinite;

        &:hover {
            animation-play-state: paused;
        }
    ` : ''}
`;

const Planet = ({text, href, height, image, radius, 'width-rel': relativeWidth}: PlanetData) => {
    const tooltipId = `${text}-p`;

    return (
        <>
            <Tooltip id={tooltipId} place='bottom' variant='dark'/>
            <PlanetLink
                to={href}
                aria-label={text}
                $height={height}
                $width={relativeWidth ? relativeWidth * height : height}
                $image={image}
                $radius={radius}
                data-tooltip-id={tooltipId}
                data-tooltip-content={text} />
        </>
    );
}

export default Planet;
