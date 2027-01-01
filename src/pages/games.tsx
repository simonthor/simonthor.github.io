const Games = () => {
    return (
        <>
            <h1>Games</h1>
            <p>Here are the games I have made. They run directly in your browser, so no need to install anything.</p>
            {/* On a narrow screen, the text wraps to below the screenshot */}
            <div style={{display: 'flex', flexWrap: 'wrap', gap: '0 2rem'}}>
                <img
                    src="/images/fractal-firework.jpg"
                    alt="Screenshot of the game: a red balloon between colorful fractals in the night sky over Stockholm"
                    style={{width: '480px', maxWidth: '100%', boxSizing: 'border-box', alignSelf: 'flex-start'}}
                />
                <div style={{flex: '1 1 300px'}}>
                    <h2><a href="/fractal-firework.html">Fractal Fireworks</a></h2>
                    <p>A small New Years-themed game, where you play as a balloon and have to avoid the fireworks. The fireworks are fractal-shaped, which are all generated in real-time!</p>
                    <p>There are several other surprises, but you will have to find out what they are by playing.</p>
                    <p>Supports single-player (desktop and mobile), two-player and PvP (desktop only, since it requires a keyboard).</p>
                </div>
            </div>
        </>
    );
}

export default Games;
