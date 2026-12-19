/**
 * PlagiCheck - Authentication Context
 * Manages login, registration, user session, and demo profiles
 */

import React, { createContext, useContext, useEffect, useState } from 'react';
import { dbService, setStoredAuthToken } from '../services/dbStore';
import { LoginOtpChallenge, User, RegisterOtpChallenge, ForgotPasswordChallenge } from '../types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  requestLogin: (email: string, password: string) => Promise<LoginOtpChallenge | User>;
  verifyOtp: (tempToken: string, otp: string) => Promise<User>;
  resendOtp: (tempToken: string) => Promise<{ success: boolean; message: string; devOtp?: string }>;
  register: (name: string, email: string, password: string, role?: string, institution?: string) => Promise<User>;
  logout: () => void;
  updateProfile: (updates: Partial<Pick<User, 'name' | 'role' | 'institution'>>) => void;
  loginAsDemoUser: (type: 'faculty' | 'student') => Promise<User>;
  forgotPassword: (email: string) => Promise<ForgotPasswordChallenge>;
  resetPasswordVerifyOtp: (tempToken: string, otp: string) => Promise<{ resetToken: string }>;
  resetPassword: (resetToken: string, newPassword: string, confirmPassword: string) => Promise<void>;
  registerInitiate: (name: string, email: string, password: string, role?: string, institution?: string) => Promise<RegisterOtpChallenge>;
  verifyRegistrationOtp: (tempToken: string, otp: string) => Promise<void>;
}

const API_BASE = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

async function postAuthJson(path: string, body: unknown) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      res.status >= 500
        ? 'Server is waking up. Please wait 15–30 seconds and try again.'
        : 'Backend API is not connected to this deployment. Set VITE_API_BASE_URL to your Flask server URL.'
    );
  }
  const data = await res.json();
  return { res, data };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    // Load initial user session from dbService
    const current = dbService.getCurrentUser();
    setUser(current);
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const loggedUser = await dbService.authenticate(email, password);
    setUser(loggedUser);
    return loggedUser;
  };

  const requestLogin = async (email: string, password: string): Promise<LoginOtpChallenge | User> => {
    const result = await dbService.requestLogin(email, password);
    if (!('requiresOtp' in result)) {
      setUser(result as User);
    }
    return result;
  };

  const verifyOtp = async (tempToken: string, otp: string): Promise<User> => {
    const verifiedUser = await dbService.verifyLoginOtp(tempToken, otp);
    setUser(verifiedUser);
    return verifiedUser;
  };

  const resendOtp = async (tempToken: string) => {
    return dbService.resendLoginOtp(tempToken);
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    role = 'Student',
    institution = 'Academic Institution'
  ): Promise<User> => {
    const newUser = await dbService.registerUser(name, email, password, role, institution);
    setUser(newUser);
    return newUser;
  };

  const logout = () => {
    dbService.setCurrentUser(null);
    setUser(null);
  };

  const updateProfile = (updates: Partial<Pick<User, 'name' | 'role' | 'institution'>>) => {
    if (!user) return;
    const updated = dbService.updateUserProfile(user.id, updates);
    setUser(updated);
  };

  const loginAsDemoUser = async (type: 'faculty' | 'student'): Promise<User> => {
    if (type === 'faculty') {
      return login('alex.morgan@university.edu', 'plagicheck123');
    } else {
      return login('elena.student@university.edu', 'plagicheck123');
    }
  };

  const forgotPassword = async (email: string): Promise<ForgotPasswordChallenge> => {
    const { res, data } = await postAuthJson('/api/v1/auth/forgot-password', { email });
    if (!res.ok) throw new Error(data.error || 'Failed to initiate password reset.');
    return data;
  };

  const resetPasswordVerifyOtp = async (tempToken: string, otp: string): Promise<{ resetToken: string }> => {
    const { res, data } = await postAuthJson('/api/v1/auth/reset-password/verify', { tempToken, otp });
    if (!res.ok) throw new Error(data.error || 'Invalid or expired code.');
    return data;
  };

  const resetPassword = async (resetToken: string, newPassword: string, confirmPassword: string): Promise<void> => {
    const { res, data } = await postAuthJson('/api/v1/auth/reset-password', {
      resetToken,
      newPassword,
      confirmPassword
    });
    if (!res.ok) throw new Error(data.error || 'Password reset failed.');
  };

  const registerInitiate = async (
    name: string,
    email: string,
    password: string,
    role = 'Student',
    institution = 'Academic Institution'
  ): Promise<RegisterOtpChallenge> => {
    const { res, data } = await postAuthJson('/api/v1/auth/register/initiate', {
      name,
      email,
      password,
      role,
      institution
    });
    if (!res.ok) throw new Error(data.error || 'Registration failed.');
    if (data.requiresOtp === false && data.user) {
      if (data.tokens?.accessToken) {
        setStoredAuthToken(data.tokens.accessToken);
      }
      const verifiedUser: User = { ...data.user, id: String(data.user.id) };
      dbService.setCurrentUser(verifiedUser);
      setUser(verifiedUser);
    }
    return data;
  };

  const verifyRegistrationOtp = async (tempToken: string, otp: string): Promise<void> => {
    const { res, data } = await postAuthJson('/api/v1/auth/register/verify-otp', { tempToken, otp });
    if (!res.ok) throw new Error(data.error || 'OTP verification failed.');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        login,
        requestLogin,
        verifyOtp,
        resendOtp,
        register,
        logout,
        updateProfile,
        loginAsDemoUser,
        forgotPassword,
        resetPasswordVerifyOtp,
        resetPassword,
        registerInitiate,
        verifyRegistrationOtp
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
