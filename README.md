# Línea Industrial · Gestión

App de gestión para Línea Industrial: ventas, clientes, caja, compras, proveedores, cuentas corrientes y sueldos.

- **Web:** React + Vite + Tailwind (carpeta `src/`).
- **Base de datos:** Supabase (carpeta `supabase/migrations/`, aplicar en orden).
- **Acceso:** cada persona crea su cuenta desde el login y el dueño la habilita en Ajustes.

## Cómo funciona la plata

- **Caja:** cada ingreso o egreso es un movimiento en una billetera (Efectivo, Banco, Mercado Pago…).
- **Cuenta corriente** de cada contacto = ventas − cobros − compras + pagos ± ajustes.
  Saldo positivo: nos debe. Negativo: le debemos. Un contacto puede ser cliente y proveedor a la vez (ej. Plegarte).
- **Sueldos:** se liquida por período (básico + extras − descuentos − adelantos) y se paga desde la caja.

## Desarrollo

```bash
npm install
cp .env.example .env   # completar URL y clave publicable de Supabase
npm run dev
```
