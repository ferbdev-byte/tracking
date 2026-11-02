import { ForceMotionProvider } from '../../components/three/hooks/useReducedMotion';

// Login page uses a blank layout (no Sidebar); luôn chạy hiệu ứng dù OS bật giảm chuyển động
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <ForceMotionProvider>{children}</ForceMotionProvider>;
}
