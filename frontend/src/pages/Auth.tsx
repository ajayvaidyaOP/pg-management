import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { auth, demoEnabled } from '../lib/api';
import { demoAccounts } from '../lib/demo';
import { useApp } from '../lib/context';
import { BrandCredit, Logo } from '../components/Shell';
import { brand } from '../lib/brand';
import DemoGuide from '../components/DemoGuide';
import { Button, Field, Input } from '../components/ui';

export default function Auth({ mode = 'login' }: { mode?: 'login' | 'register' | 'forgot' | 'reset' | 'verify' | 'invite' }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, setUser } = useApp();
  const [data, setData] = useState({ name: '', email: '', password: '', businessName: '' });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [guide, setGuide] = useState(false);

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
        const u = await auth.acceptInvite(params.get('token') || '', data.password);
        setUser(u);
        navigate('/');
      } else {
        await auth.verify(params.get('token') || '');
        setDone(true);
      }
    } catch (e: any) {
      setError(e.response?.data?.message || e.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const demo = async () => {
    setLoading(true);
    setError('');
    try {
      setUser(await auth.login(demoAccounts.subscriber.email, demoAccounts.subscriber.password));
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

  const fill = (account: typeof demoAccounts.admin | typeof demoAccounts.subscriber) => {
    setData((value) => ({ ...value, email: account.email, password: account.password }));
    setError('');
  };

  return (
    <div className="auth-layout">
      <aside className="auth-visual" aria-label={`About ${brand.name}`}>
        <div className="auth-visual-top"><Logo /><span className="auth-visual-pill"><span /> MADE FOR BETTER LIVING</span></div>
        <div className="auth-visual-main">
          <span className="auth-hero-kicker"><Sparkles size={17} /> THE SMARTER WAY TO MANAGE YOUR PG</span>
          <h1>Good spaces.<br /><em>Better living.</em></h1>
          <p>From the first enquiry to the last rent payment. One beautifully simple workspace for everything you manage.</p>
          <div className="auth-hero-features"><span><Building2 size={17} /> Property operations</span><span><Users size={17} /> Tenant experience</span></div>
        </div>
        <div className="auth-visual-bottom"><div className="auth-hero-stats"><span><strong>04</strong><small>Sample properties</small></span><span><strong>240</strong><small>Sample beds</small></span><span><strong>01</strong><small>Connected workspace</small></span></div><small>© 2026 {brand.name}. Built for better living.</small></div>
      </aside>

      <main className="auth-side">
        <div className="auth-form">
          <button className="text-link auth-back" onClick={() => user ? navigate(user.role === 'SUPER_ADMIN' ? '/admin' : '/') : demoEnabled ? demo() : navigate('/')}><ArrowLeft size={16} /> Back to workspace</button>
          <div className="auth-heading">
            <span className="auth-eyebrow"><span /> WORKSPACE ACCESS</span>
            <h2>{mode === 'login' ? 'Welcome back.' : mode === 'register' ? `Accounts are created by ${brand.name}.` : mode === 'forgot' ? 'Forgot your password?' : mode === 'reset' ? 'Set a new password.' : mode === 'invite' ? 'Accept your invitation.' : 'Verify your email.'}</h2>
            <p>{mode === 'login' ? `Sign in to your ${brand.name} workspace.` : mode === 'register' ? 'Contact your platform administrator for your login email and password. Public registration is disabled.' : mode === 'forgot' ? "Enter your email and we'll help you get back in." : mode === 'reset' ? 'Choose a strong password for your account.' : mode === 'invite' ? 'Set a password to join your business workspace.' : 'Confirm your email to secure your account.'}</p>
          </div>

          {mode === 'register' ? (
            <div className="auth-register"><p className="auth-note">Your administrator will create your owner account. After signing in, you can add your own properties, rooms, beds and staff within your subscriptions.</p><Button onClick={() => navigate('/login')}>Back to sign in <ArrowRight size={16} /></Button></div>
          ) : done ? (
            <div className="auth-done"><div className="empty-icon"><Check size={28} /></div><p>{mode === 'forgot' ? 'If an account exists, a reset was requested. Email delivery depends on a configured provider.' : mode === 'reset' ? 'Your password has been reset. You can now sign in.' : 'Your email has been verified.'}</p><Button onClick={() => navigate('/login')}>Back to sign in <ArrowRight size={16} /></Button></div>
          ) : (
            <form className="auth-form-fields" onSubmit={submit}>
              {['login', 'forgot'].includes(mode) && <Field label="Email address" required><div className="auth-input-wrap"><Mail size={18} /><Input aria-label="Email address" type="email" autoCapitalize="none" spellCheck={false} required value={data.email} onChange={(e) => setData({ ...data, email: e.target.value })} placeholder="you@business.com" autoComplete="username" /></div></Field>}
              {['login', 'reset', 'invite'].includes(mode) && <Field label="Password" required><div className="auth-input-wrap"><LockKeyhole size={18} /><Input aria-label="Password" type={show ? 'text' : 'password'} required minLength={mode === 'login' ? 1 : 8} value={data.password} onChange={(e) => setData({ ...data, password: e.target.value })} placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /><button type="button" className="auth-password-toggle" onClick={() => setShow(!show)} aria-label="Toggle password visibility">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></Field>}
              {mode === 'login' && <button type="button" className="text-link auth-forgot" onClick={() => navigate('/forgot-password')}>Forgot password?</button>}
              {error && <div className="error-banner" role="alert">{error}</div>}
              <Button type="submit" loading={loading}>{mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Request reset link' : mode === 'reset' ? 'Reset password' : mode === 'invite' ? 'Accept invitation' : 'Verify email'} <ArrowRight size={17} /></Button>
            </form>
          )}

          {mode === 'login' && demoEnabled && <section className="auth-demo" aria-label="Demo accounts"><div className="auth-demo-divider"><span /> <span>OR EXPLORE THE DEMO</span> <span /></div><div className="auth-demo-grid"><article className="auth-demo-card"><div className="auth-demo-title"><span className="auth-demo-icon admin"><ShieldCheck size={19} /></span><div><strong>Super admin</strong><small>Manage subscribers & billing</small></div></div><div className="auth-demo-credentials"><span><b>Email</b><code>{demoAccounts.admin.email}</code></span><span><b>Password</b><code>{demoAccounts.admin.password}</code></span></div><button type="button" className="auth-fill" aria-label="Use super admin credentials" onClick={() => fill(demoAccounts.admin)}><KeyRound size={14} /> Use these credentials</button><Button variant="secondary" onClick={platformDemo} loading={loading}>Explore platform demo <ArrowRight size={15} /></Button></article><article className="auth-demo-card"><div className="auth-demo-title"><span className="auth-demo-icon owner"><Building2 size={19} /></span><div><strong>Subscriber / owner</strong><small>Explore a populated workspace</small></div></div><div className="auth-demo-credentials"><span><b>Email</b><code>{demoAccounts.subscriber.email}</code></span><span><b>Password</b><code>{demoAccounts.subscriber.password}</code></span></div><button type="button" className="auth-fill" aria-label="Use subscriber credentials" onClick={() => fill(demoAccounts.subscriber)}><KeyRound size={14} /> Use these credentials</button><Button variant="secondary" onClick={demo} loading={loading}>Explore demo workspace <ArrowRight size={15} /></Button></article></div><p className="auth-note">Demo data only. No real payments or messages are sent. <button type="button" className="text-link auth-guide" onClick={() => setGuide(true)}>How does the demo work?</button></p></section>}
          {mode === 'login' && <div className="auth-link">Need access? Contact your platform administrator for an owner account.</div>}
          <div className="auth-brand-credit"><BrandCredit /></div>
        </div>
      </main>
      {guide && <DemoGuide onClose={() => setGuide(false)} />}
    </div>
  );
}
