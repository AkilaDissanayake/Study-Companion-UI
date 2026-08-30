import { useEffect } from 'react';

/**
 * Forces the light theme on pages shown before anyone has a theme
 * preference of their own (landing, login, signup, verify-email, ...).
 * Without this, main.jsx's synchronous "apply the last cached theme"
 * optimization (for returning authenticated users) can leak a *different*
 * account's dark-mode preference — cached under the same global
 * `localStorage['theme']` key — onto a page a brand-new or logged-out
 * visitor has never personalized.
 *
 * Only sets the DOM attribute, never localStorage, so a genuine returning
 * user's saved preference is untouched and gets correctly re-applied by
 * AppLayout once their session/config resolves after login.
 */
export default function useForceLightTheme() {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
  }, []);
}
