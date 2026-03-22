/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/client/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'agent-idle': '#6b7280',
        'agent-running': '#3b82f6',
        'agent-blocked': '#f59e0b',
        'agent-failed': '#ef4444',
        'msg-action': '#8b5cf6',
        'msg-information': '#06b6d4',
        'msg-query': '#f59e0b',
        'msg-result': '#10b981',
        'msg-directive': '#ef4444',
        'msg-status': '#6b7280',
        'msg-user': '#3b82f6',
      },
    },
  },
  plugins: [],
}
