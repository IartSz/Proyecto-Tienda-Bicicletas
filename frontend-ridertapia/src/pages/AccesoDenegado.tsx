import { Link } from 'react-router';

// Con sesion, pero sin el rol que pide la ruta
const AccesoDenegado = () => {
  return (
    <section className="container py-5 text-center">
      <i className="bi bi-shield-lock" style={{ fontSize: '3.5rem' }}></i>
      <h1 className="display-4 fw-bold mt-3 mb-1">403</h1>
      <h2 className="h4 mb-3">No tienes acceso a esta sección</h2>
      <p className="text-muted">Esta parte de la tienda es solo para administradores.</p>
      <Link to="/" className="btn btn-brand mt-2"><i className="bi bi-arrow-left me-2"></i>Volver a la tienda</Link>
    </section>
  );
};

export default AccesoDenegado;
