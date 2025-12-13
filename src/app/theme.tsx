// src/app/theme.ts
import { createTheme } from '@mui/material/styles';

const theme = createTheme({
    palette: {
        primary: {
            main: '#4f46e5',
        },
        success: {
            main: '#10b981',
        },
        warning: {
            main: '#f97316',
        }
    },
    typography: {
        fontFamily: 'Roboto, sans-serif',
    }
});

export default theme;