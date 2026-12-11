import { Link } from 'react-router-dom';
import { useServices } from '../services';

export function LoginPage() {
  const url = useServices().roomApi.loginUrl();
  return (
    <div style={{ textAlign: 'center', padding: 24 }}>
      {url ? <a href={url}>Login</a> : <Link to="/room">ローカルで遊ぶ（ログイン不要）</Link>}
    </div>
  );
}
