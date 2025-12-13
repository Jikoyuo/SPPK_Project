// src/app/ThemeRegistry.tsx
'use client';
import * as React from 'react';
import createCache from '@emotion/cache';
import { useServerInsertedHTML } from 'next/navigation';
import { CacheProvider } from '@emotion/react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import theme from './theme';

const THEME_CACHE_KEY = 'my-mui-emotion-cache';

export default function ThemeRegistry(props: { children: React.ReactNode }) {
    const { children } = props;

    const [emotionCache] = React.useState(() => {
        return createCache({ key: THEME_CACHE_KEY });
    });

    useServerInsertedHTML(() => {
        const serialized = emotionCache.key;
        const rules = emotionCache.sheet.tags.map((tag) => tag.outerHTML).join('');

        emotionCache.sheet.flush();

        return (
            <style
                data-emotion={`${THEME_CACHE_KEY} ${serialized}`}
                dangerouslySetInnerHTML={{ __html: rules }}
            />
        );
    });

    return (
        <CacheProvider value={emotionCache}>
            <ThemeProvider theme={theme}>
                <CssBaseline />
                {children}
            </ThemeProvider>
        </CacheProvider>
    );
}