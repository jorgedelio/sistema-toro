/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        delio: {
          negro: '#000000',
          naranja: '#ff6410',
          blanco: '#ffffff',
        },
      },
      fontFamily: {
        // Tipografía moderna estilo SF Pro / Inter para títulos y cuerpo
        titulo: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        cuerpo: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      fontSize: {
        titulo: ['30px', { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '800' }],
        subtitulo: ['28px', { lineHeight: '1.15', letterSpacing: '-0.01em', fontWeight: '700' }],
      },
      borderRadius: {
        // Esquinas generosas estilo "squircle" de Apple
        xl: '1rem',
        '2xl': '1.25rem',
        '3xl': '1.5rem',
        squircle: '1.5rem',
      },
      boxShadow: {
        // Sombras suaves y difusas con un ligero tinte (no gris puro)
        suave: '0 4px 20px -4px rgb(30 30 60 / 0.10), 0 2px 8px -2px rgb(30 30 60 / 0.06)',
        tarjeta: '0 8px 30px -8px rgb(30 30 60 / 0.12), 0 2px 10px -4px rgb(30 30 60 / 0.06)',
        flotante: '0 16px 50px -12px rgb(20 20 50 / 0.30)',
      },
      backdropBlur: {
        glass: '16px',
      },
    },
  },
  plugins: [],
};
