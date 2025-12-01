/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'deep-blue': '#004B84',
        'sky-blue': '#5EC8E0',
        'accent-yellow': '#FFD500',
        'dark-text': '#1A1A1A',
        primary: {
          50: '#e6f3f9',
          100: '#cce7f3',
          200: '#99cfe7',
          300: '#66b7db',
          400: '#5EC8E0',
          500: '#004B84',
          600: '#003c6a',
          700: '#002d4f',
          800: '#001e35',
          900: '#000f1a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in',
        'slide-up': 'slideUp 0.5s ease-out',
        'slide-down': 'slideDown 0.5s ease-out',
        'pulse-glow': 'pulseGlow 2s infinite',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 20px rgba(255, 213, 0, 0.5)' },
          '50%': { boxShadow: '0 0 40px rgba(255, 213, 0, 0.8)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-blue': 'linear-gradient(135deg, #004B84 0%, #5EC8E0 100%)',
        'gradient-yellow': 'linear-gradient(135deg, #FFD500 0%, #FFA500 100%)',
      },
    },
  },
  plugins: [],
}

