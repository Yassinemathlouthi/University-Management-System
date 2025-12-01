import React, { createContext, useContext, useState, useEffect } from 'react';
import { isAuthenticated, getStoredUser, getCurrentUser, logout as logoutUser } from '../lib/auth';

const AuthContext = createContext({});

// Hook must be defined before component for Fast Refresh compatibility
const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = async () => {
    try {
      // FIRST: Always try to load from localStorage immediately (fast, reliable)
      // This ensures user is available even if API call fails
      const storedUser = getStoredUser();
      const hasToken = isAuthenticated();
      
      // CRITICAL: Set user and loading state immediately from localStorage
      // This prevents ProtectedRoute from redirecting while API call is in progress
      if (storedUser && hasToken) {
        setUser(storedUser); // Set user immediately from localStorage
        setLoading(false); // Set loading to false early so ProtectedRoute can work
      } else if (!hasToken) {
        // No token, clear user
        setUser(null);
        setLoading(false);
        return; // Exit early if no token
      }

      // THEN: Try to refresh from API in background (non-blocking)
      // getCurrentUser() no longer clears localStorage, so this is safe
      if (hasToken) {
        try {
          const { data, error } = await getCurrentUser();
          if (data) {
            // Update user with fresh data from API
            setUser(data);
            // Also update localStorage with fresh data
            localStorage.setItem('user', JSON.stringify(data));
          } else if (error) {
            // API returned error - but localStorage is still intact
            // Keep using storedUser (already set above)
            // Only log if it's a real auth error (401)
            if (error.message && !error.message.includes('network') && !error.message.includes('timeout')) {
              console.warn('Failed to refresh user from API, using localStorage:', error.message);
            }
          }
        } catch (apiError) {
          // API call failed - but localStorage is still intact (getCurrentUser doesn't clear it)
          // Keep using storedUser (already set above)
          // Only log if it's not a network error
          if (apiError.response?.status !== 401 && apiError.code !== 'ECONNABORTED') {
            console.warn('API call failed, using localStorage:', apiError.message);
          }
        }
      }
    } catch (error) {
      // Catch any unexpected errors in loadUser
      console.error('Error in loadUser:', error);
      // Try to get from localStorage as fallback
      try {
        const storedUser = getStoredUser();
        if (storedUser && isAuthenticated()) {
          setUser(storedUser);
        } else {
          setUser(null);
        }
      } catch (fallbackError) {
        console.error('Error getting stored user:', fallbackError);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  // Listen for storage changes (when user logs in in another tab or after login)
  useEffect(() => {
    let focusTimeout = null;
    let lastFocusTime = 0;
    const FOCUS_DEBOUNCE_MS = 2000; // Only refresh once every 2 seconds max
    const MIN_TIME_BETWEEN_FOCUS = 5000; // Minimum 5 seconds between focus refreshes

    const handleStorageChange = () => {
      try {
        console.log('AuthProvider - Storage changed, reloading user...');
        loadUser();
      } catch (error) {
        console.error('Error in storage change handler:', error);
        // Don't break the app if storage change handler fails
      }
    };

    const handleFocus = () => {
      try {
        // Debounce: Clear any pending focus handler
        if (focusTimeout) {
          clearTimeout(focusTimeout);
          focusTimeout = null;
        }

        // Check if enough time has passed since last focus
        const now = Date.now();
        if (now - lastFocusTime < MIN_TIME_BETWEEN_FOCUS) {
          console.log('AuthProvider - Focus event ignored (too soon after last focus)');
          return;
        }

        // Check if user is already authenticated before refreshing
        const storedUser = getStoredUser();
        const hasToken = isAuthenticated();
        
        // If we have valid auth data, only refresh in background (non-blocking)
        // Don't clear user or cause redirects
        if (storedUser && hasToken && user) {
          console.log('AuthProvider - Window focused, user already authenticated, refreshing in background...');
          lastFocusTime = now;
          
          // Debounce: Wait a bit before refreshing to avoid rapid calls
          focusTimeout = setTimeout(() => {
            // Only refresh from API if we have valid token
            // Don't call full loadUser() which might cause issues
            // Instead, just try to refresh user data in background
            if (hasToken) {
              getCurrentUser()
                .then(({ data, error }) => {
                  if (data) {
                    setUser(data);
                    localStorage.setItem('user', JSON.stringify(data));
                  }
                  // If error, keep using existing user - don't clear it
                })
                .catch((err) => {
                  // Silently fail - keep using existing user
                  console.warn('Background user refresh failed on focus:', err.message);
                });
            }
            focusTimeout = null;
          }, FOCUS_DEBOUNCE_MS);
        } else if (!hasToken || !storedUser) {
          // No valid auth - this is fine, just log it
          console.log('AuthProvider - Window focused, no valid auth found');
        }
      } catch (error) {
        console.error('Error in focus handler:', error);
        // Don't break the app if focus handler fails
      }
    };

    window.addEventListener('storage', handleStorageChange);
    
    // Also check when the window regains focus
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('focus', handleFocus);
      if (focusTimeout) {
        clearTimeout(focusTimeout);
      }
    };
  }, [user]);

  const signOut = async () => {
    try {
      await logoutUser();
    } catch (error) {
      console.error('Error in signOut:', error);
      // Even if logout fails, clear local state
    } finally {
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      await loadUser();
    } catch (error) {
      console.error('Error in refreshUser:', error);
      // Don't break the app if refresh fails
    }
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
    // Also update localStorage
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  const value = {
    user,
    loading,
    signOut,
    refreshUser,
    updateUser,
    // Make isAuthenticated reactive - check both user state and localStorage
    isAuthenticated: !!user || isAuthenticated()
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Set display name for Fast Refresh compatibility
AuthProvider.displayName = 'AuthProvider';

// Export hook and component separately for Fast Refresh compatibility
export { useAuth };
export default AuthProvider;
