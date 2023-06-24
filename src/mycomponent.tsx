import { BlurFilter } from 'pixi.js';
import { Stage, Container, Sprite, Text } from '@pixi/react';
import { useMemo } from 'react';
import { logDOM } from '@testing-library/react';
import React from 'react';

export const MyComponent = () => {
    const blurFilter = useMemo(() => new BlurFilter(4), []);
    const [logo, setLogo] = React.useState("");
    setLogo("https://pixijs.io/pixi-react/img/bunny.png");

    return (
        <Stage>
            <Sprite
                image={logo}
                x={400}
                y={270}
                anchor={{ x: 0.5, y: 0.5 }}
            />

            <Container x={400} y={330}>
                <Text text="Hello World" anchor={{ x: 0.5, y: 0.5 }} filters={[blurFilter]} />
            </Container>
        </Stage>
    );
};