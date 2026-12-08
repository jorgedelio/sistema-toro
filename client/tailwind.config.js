/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta de marca Toro. `naranja` es el color de acción (botones, ítem
        // activo, foco); `naranja-hondo` y `naranja-claro` existen solo para que el
        // texto naranja pase WCAG AA: hondo sobre tintes claros (badges), claro
        // sobre fondos oscuros. `oliva` es decorativo: nunca como texto.
        toro: {
          vino: '#500711',
          crema: '#F2D69D',
          naranja: '#C84D19',
          'naranja-hondo': '#A63F14',
          'naranja-claro': '#EA8458',
          oliva: '#947C22',
        },
        // Neutros oscuros teñidos hacia el vino: el tema oscuro conserva su
        // estructura (950 fondo, 900 superficie, 800/700 bordes) pero con calidez
        // de marca. 50–600 quedan como la escala neutral de Tailwind, así el tema
        // claro no cambia.
        neutral: {
          // 500 es el gris de texto secundario en ambos temas. Depende del tema (ver
          // --neutral-500 en index.css): #737373 en claro y #909090 en oscuro, para que
          // pase AA (≥4.5:1) también sobre las superficies teñidas de vino.
          500: 'rgb(var(--neutral-500) / <alpha-value>)',
          700: '#4b3537',
          800: '#331f21',
          900: '#1f1214',
          950: '#13090a',
        },
      },
      fontFamily: {
        titulo: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
        cuerpo: ['Poppins', 'system-ui', '-apple-system', 'sans-serif'],
      },
      // La UI del sistema usa Poppins 400/500/600: `font-bold` & cía. se mapean a 600
      // a propósito (jerarquía sobria). 700 también se carga, pero solo lo usa el botón
      // de las pantallas de auth (components/auth.css, con font-weight explícito).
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
