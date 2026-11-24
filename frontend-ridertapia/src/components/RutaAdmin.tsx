import { Navigate, Outlet, useLocation } from 'react-router';
import useSesion from '../hooks/useSesion';
import AccesoDenegado from '../pages/AccesoDenegado';

// Envuelve las rutas /admin: sin sesion va al login; un cliente ve acceso denegado
const RutaAdmin = () => {
  const { sesion } = useSesion();
  const { pathname } = useLocation();

  if (!sesion) return <Navigate to={`/login?volver=${encodeURIComponent(pathname)}`} replace />;
  if (sesion.rol !== 'ADMIN') return <AccesoDenegado />;
  return <Outlet />;
};

export default RutaAdmin;
