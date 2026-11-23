import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import AdminSidebar from '../components/admin/AdminSidebar';
import useSesion from '../hooks/useSesion';
import { iniciales } from '../utils/formato';

const SECCIONES: Record<string, string> = {
  pedidos: 'Pedidos',
  productos: 'Productos',
  inventario: 'Inventario',
  categorias: 'Categorías',
  clientes: 'Clientes',
  reportes: 'Reportes',
  buscar: 'Búsqueda'
};

// Titulo de la cabecera segun la ruta
const tituloDe = (ruta: string): string => {
  if (ruta.endsWith('/nuevo')) return 'Nuevo producto';
  if (ruta.endsWith('/editar')) return 'Editar producto';
  const seccion = ruta.split('/')[2] ?? '';
  return SECCIONES[seccion] ?? 'Resumen';
};

const AdminLayout = () => {
  const { pathname } = useLocation();
  const titulo = tituloDe(pathname);
  const { sesion } = useSesion();

  // Tema oscuro solo dentro del panel
  useEffect(() => {
    document.body.classList.add('adm');
    document.documentElement.setAttribute('data-bs-theme', 'dark');
    return () => {
      document.body.classList.remove('adm');
      document.documentElement.removeAttribute('data-bs-theme');
    };
  }, []);

  useEffect(() => {
    document.title = `${titulo} · Panel Rider Tapia`;
  }, [titulo]);

  return (
    <div className="adm-layout">
      <AdminSidebar />
      <main className="adm-main">
        <header className="adm-top">
          <button className="btn btn-outline-light d-lg-none" type="button" data-bs-toggle="offcanvas" data-bs-target="#sidebar" aria-label="Abrir menú">
            <i className="bi bi-list"></i>
          </button>
          <h1>{titulo}</h1>
          <div className="adm-user">
            <Link className="btn btn-outline-light" to="/admin/buscar" aria-label="Buscar en el panel" title="Buscar">
              <i className="bi bi-search"></i>
            </Link>
            <div className="text-end"><strong>{sesion ? `${sesion.nombre} ${sesion.apellido}` : 'Administrador'}</strong><small>{sesion?.emailCliente}</small></div>
            <span className="adm-avatar" aria-hidden="true">{sesion ? iniciales(sesion.nombre, sesion.apellido) : 'AD'}</span>
          </div>
        </header>
        <div className="adm-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AdminLayout;
