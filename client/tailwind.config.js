/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta de marca Toro. En el interior (Toro Glass) la acción es el primario
        // vino/crema (`tg-primary`) y el naranja es acento de gráficas e indicadores;
        // para texto naranja chico usar `tg-accent-text`. `naranja-hondo` y
        // `naranja-claro` quedan por compatibilidad. `oliva` es decorativo: nunca texto.
        toro: {
          vino: '#500711',
          crema: '#F2D69D',
          naranja: '#C84D19',
          'naranja-hondo': '#A63F14',
          'naranja-claro': '#EA8458',
          oliva: '#947C22',
        },
        // Escala neutral = alias de los tokens Toro Glass (canales en
        // theme/toro-glass.css, distintos por tema). Mismo sentido que Tailwind
        // (50 claro → 950 oscuro); 400–600 son texto secundario y pasan AA sobre
        // el vidrio en ambos temas. Así las ~640 clases neutral-* sueltas de las
        // páginas adoptan la calidez del vidrio sin tocarlas.
        neutral: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
            .map((n) => [n, `rgb(var(--n-${n}) / <alpha-value>)`]),
        ),
        // Tokens Toro Glass para usar en clases (bg-tg-card, text-tg-muted…).
        // Los que tienen canales admiten opacidad (bg-tg-danger/10).
        tg: {
          ink: 'rgb(var(--tg-ink-rgb) / <alpha-value>)',
          muted: 'rgb(var(--tg-muted-rgb) / <alpha-value>)',
          primary: 'rgb(var(--tg-primary-rgb) / <alpha-value>)',
          'primary-ink': 'var(--tg-primary-ink)',
          accent: 'rgb(var(--tg-accent-rgb) / <alpha-value>)',
          'accent-text': 'var(--tg-accent-text)',
          success: 'rgb(var(--tg-success-rgb) / <alpha-value>)',
          warning: 'rgb(var(--tg-warning-rgb) / <alpha-value>)',
          danger: 'rgb(var(--tg-danger-rgb) / <alpha-value>)',
          info: 'rgb(var(--tg-info-rgb) / <alpha-value>)',
          surface: 'rgb(var(--tg-surface-rgb) / <alpha-value>)',
          line: 'var(--tg-line)',
          rim: 'var(--tg-rim)',
          card: 'var(--tg-card)',
          raised: 'var(--tg-raised)',
          inner: 'var(--tg-inner)',
          track: 'var(--tg-track)',
        },
      },
      fontFamily: {
        titulo: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
        cuerpo: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
      },
      // La UI usa Poppins 400/500/600: `font-bold` & cía. se mapean a 600 a propósito
      // (jerarquía sobria). 700 se usa explícito en CSS: cifras grandes de Toro Glass
      // (.tg-metrica-valor, .tg-cifra) y el botón de las pantallas de acceso.
      fontWeight: {
        bold: '600',
        extrabold: '600',
        black: '600',
      },
      fontSize: {
        titulo: ['30px', { lineHeight: '1.15', letterSpacing: '-0.02em', fontWeight: '600' }],
        subtitulo: ['28px', { lineHeight: '1.2', letterSpacing: '-0.01em', fontWeight: '600' }],
      },
      borderRadius: {
        // Esquinas generosas estilo "squircle" de Apple
        xl: '1rem',
        '2xl': '1.25rem',
        '3xl': '1.5rem',
        squircle: '1.5rem',
      },
      boxShadow: {
        // Sombras suaves teñidas de vino (canal --tg-shadow-rgb, distinto por tema)
        suave: '0 4px 20px -4px rgb(var(--tg-shadow-rgb) / 0.12), 0 2px 8px -2px rgb(var(--tg-shadow-rgb) / 0.07)',
        tarjeta: '0 8px 30px -8px rgb(var(--tg-shadow-rgb) / 0.14), 0 2px 10px -4px rgb(var(--tg-shadow-rgb) / 0.07)',
        flotante: '0 16px 50px -12px rgb(var(--tg-shadow-rgb) / 0.32)',
      },
      backdropBlur: {
        glass: '16px',
      },
    },
  },
  plugins: [],
};
