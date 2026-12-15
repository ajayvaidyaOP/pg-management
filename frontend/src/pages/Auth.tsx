import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
} from 'lucide-react';
import { auth, demoEnabled } from '../lib/api';
import { useApp } from '../lib/context';
import { Logo } from '../components/Shell';
import { Button, Field, Input } from '../components/ui';
export default function Auth({
  mode = 'login',
}: {
  mode?: 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'invite';
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setUser, toast } = useApp();
  const [data, setData] = useState({
    name: '',
    email: '',
    password: '',
    businessName: '',
  });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const u = await auth.login(data.email, data.password);
        setUser(u);
        navigate(u.role === 'SUPER_ADMIN' ? '/admin' : '/');
      } else if (mode === 'register') {
        const u = await auth.register(data);
        setUser(u);
        navigate('/onboarding');
      } else if (mode === 'forgot') {
        await auth.forgot(data.email);
        setDone(true);
      } else if (mode === 'reset') {
        await auth.reset(params.get('token') || '', data.password);
        setDone(true);
      } else if (mode === 'invite') {
        const u = await auth.acceptInvite(
          params.get('token') || '',
          data.password,
        );
        setUser(u);
        navigate('/');
      } else {
        await auth.verify(params.get('token') || '');
        setDone(true);
      }
    } catch (e: any) {
      setError(
        e.response?.data?.message ||
          e.message ||
          'Something went wrong. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };
  const demo = async () => {
    setLoading(true);
    try {
      setUser(await auth.demo());
      navigate('/');
    } catch {
      setError('Demo is unavailable.');
    } finally {
      setLoading(false);
    }
  };
  const platformDemo = async () => {
    setLoading(true);
    setError('');
    try {
      setUser(await auth.demoAdmin());
      navigate('/admin');
    } catch (e: any) {
      setError(e.message || 'Demo platform access is unavailable.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="auth-layout">
      <div className="auth-visual">
        <Logo />
        <div>
          <h1>
            Your PG business,
            <br />
            in harmony.
          </h1>
          <p>
            From the first enquiry to the last rent payment. One beautifully
            simple workspace for everything you manage.
          </p>
        </div>
        <small>© 2026 Staywise. Built for better living.</small>
      </div>
      <div className="auth-form">
        <button
          className="text-link"
          style={{ marginBottom: 25 }}
          onClick={() => navigate('/')}
        >
          <ArrowLeft size={15} />
          Back to workspace
        </button>
        <h2>
          {mode === 'login'
            ? 'Welcome back.'
            : mode === 'register'
              ? 'Build a better business.'
              : mode === 'forgot'
                ? 'Forgot your password?'
                : mode === 'reset'
                  ? 'Set a new password.'
                  : mode === 'invite'
                    ? 'Accept your invitation.'
                    : 'Verify your email.'}
        </h2>
        <p>
          {mode === 'login'
            ? 'Sign in to your Staywise workspace.'
            : mode === 'register'
              ? 'Start your 14-day free trial. No credit card required.'
              : mode === 'forgot'
                ? "Enter your email and we'll help you get back in."
                : mode === 'reset'
                  ? 'Choose a strong password for your account.'
                  : mode === 'invite'
                    ? 'Set a password to join your business workspace.'
                    : 'Confirm your email to secure your account.'}
        </p>
        {done ? (
          <div>
            <div className="empty-icon">
              <Check size={28} />
            </div>
            <p
              style={{
                fontSize: 13,
                lineHeight: 1.7,
                color: 'var(--secondary)',
              }}
            >
              {mode === 'forgot'
                ? 'If an account exists, a reset was requested. Email delivery depends on a configured provider.'
                : mode === 'reset'
                  ? 'Your password has been reset. You can now sign in.'
                  : 'Your email has been verified.'}
            </p>
            <Button onClick={() => navigate('/login')}>
              Back to sign in <ArrowRight size={16} />
            </Button>
          </div>
        ) : (
          <form onSubmit={submit}>
            {mode === 'register' && (
              <>
                <Field label="Full name" required>
                  <Input
                    required
                    value={data.name}
                    onChange={(e) => setData({ ...data, name: e.target.value })}
                    placeholder="Ajay Kumar"
                  />
                </Field>
                <Field label="Business name" required>
                  <Input
                    required
                    value={data.businessName}
                    onChange={(e) =>
                      setData({ ...data, businessName: e.target.value })
                    }
                    placeholder="Urban Nest Living"
                  />
                </Field>
              </>
            )}
            {['login', 'register', 'forgot'].includes(mode) && (
              <Field label="Email address" required>
                <Input
                  type="email"
                  required
                  value={data.email}
                  onChange={(e) => setData({ ...data, email: e.target.value })}
                  placeholder="you@business.com"
                />
              </Field>
            )}
            {['login', 'register', 'reset', 'invite'].includes(mode) && (
              <Field label="Password" required>
                <div style={{ position: 'relative' }}>
                  <Input
                    aria-label="Password"
                    type={show ? 'text' : 'password'}
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    value={data.password}
                    onChange={(e) =>
                      setData({ ...data, password: e.target.value })
                    }
                    placeholder={
                      mode === 'login'
                        ? 'Enter your password'
                        : 'At least 8 characters'
                    }
                  />
                  <button
                    type="button"
                    style={{
                      position: 'absolute',
                      right: 11,
                      top: 11,
                      color: 'var(--muted)',
                    }}
                    onClick={() => setShow(!show)}
                    aria-label="Toggle password visibility"
                  >
                    {show ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </Field>
            )}
            {mode === 'login' && (
              <button
                type="button"
                className="text-link"
                style={{ marginLeft: 'auto' }}
                onClick={() => navigate('/forgot-password')}
              >
                Forgot password?
              </button>
            )}
            {error && (
              <div className="error-banner" style={{ marginTop: 15 }}>
                {error}
              </div>
            )}
            <Button type="submit" loading={loading}>
              {mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Request reset link'
                    : mode === 'reset'
                      ? 'Reset password'
                      : mode === 'invite'
                        ? 'Accept invitation'
                        : 'Verify email'}
              <ArrowRight size={16} />
            </Button>
          </form>
        )}
        {mode === 'login' && demoEnabled && (
          <>
            <Button variant="secondary" onClick={demo} loading={loading}>
              Explore demo workspace
            </Button>
            <Button variant="ghost" onClick={platformDemo} loading={loading}>
              Explore platform demo
            </Button>
            <p className="auth-note">
              Demo workspace: ajay@urbannest.in · Demo@12345. Platform demo uses
              sample subscribers and no real payments.
            </p>
          </>
        )}
        {['login', 'register'].includes(mode) && (
          <div className="auth-link">
            {mode === 'login'
              ? "Don't have an account?"
              : 'Already have an account?'}{' '}
            <button
              onClick={() =>
                navigate(mode === 'login' ? '/register' : '/login')
              }
            >
              {mode === 'login' ? 'Start your free trial' : 'Sign in'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
