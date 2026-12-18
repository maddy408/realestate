/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          800: '#1B2A4A',
          900: '#14213D',
        },
        brand: {
          50: '#EAF0FF',
          600: '#3157D5',
          700: '#2646B3',
        },
        surface: {
          canvas: '#F5F7FB',
          card: '#FFFFFF',
          border: '#E2E8F0',
        },
        ink: {
          primary: '#172033',
          secondary: '#718096',
        },
        semantic: {
          success: '#16A36A',
          warning: '#E9A23B',
          danger: '#DC4545',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(20 33 61 / 0.05), 0 1px 1px -1px rgb(20 33 61 / 0.04)',
        'card-hover': '0 10px 25px -5px rgb(20 33 61 / 0.10), 0 4px 10px -6px rgb(20 33 61 / 0.05)',
      },
    },
  },
  plugins: [],
}
