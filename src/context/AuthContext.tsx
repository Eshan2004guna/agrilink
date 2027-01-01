import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { authService } from '../services/authService';
import { getSessionGeneration, subscribeSessionExpired } from '../services/apiClient';

interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<User>;
  register: (data: Parameters<typeof authService.register>[0]) => Promise<User>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  forgetSession: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const generation = getSessionGeneration();
    const unsubscribe = subscribeSessionExpired(() => setUser(null));
    const initUser = async () => {
      try {
        const stored = await authService.getCurrentUser();
        if (active && generation === getSessionGeneration()) setUser(stored);
      } catch (err) {
        console.error('Failed to get auth user:', err);
        if(active && generation === getSessionGeneration()) setUser(null);
      } finally {
        if(active) setIsLoading(false);
      }
    };
    void initUser();
    return () => { active=false; unsubscribe(); };
  }, []);

  const login = async (email: string, password?: string) => {
    const loggedIn = await authService.login(email, password);
    setUser(loggedIn);
    return loggedIn;
  };

  const register = async (data: Parameters<typeof authService.register>[0]) => {
    return authService.register(data);
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  const updateUser = async (updates: Partial<User>) => {
    if (!user) return;
    const generation = getSessionGeneration();
    const updated = await authService.updateProfile(user.id, updates);
    if(generation === getSessionGeneration()) setUser(updated);
  };

  const forgetSession = () => setUser(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user ? user.role : null,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        updateUser,
        forgetSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
