# Cómo contribuir

¡Gracias por el interés! Este es un proyecto de muestra, pero las mejoras son bienvenidas.

## Antes de empezar
1. Abre un *issue* contando qué quieres cambiar, sobre todo si es grande.
2. Haz un *fork* y una rama: `git checkout -b mejora/lo-que-sea`.

## Desarrollo
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # debe terminar sin errores
```
Para probar la nube en local: `vercel dev` (ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)).

## Estilo del código
- JavaScript moderno con módulos ES; sin frameworks de interfaz.
- Nombres de variables, funciones y comentarios en **español**, como el resto del código.
- Textos de usuario siempre con `textContent` (nunca `innerHTML`).
- Consultas SQL solo con las *tagged templates* de `@neondatabase/serverless`.
- Respeta el diseño: paleta, tipografías y esquinas rectas de `src/style.css`.

## Pull request
- Describe qué cambia y cómo lo probaste (PC y celular).
- Agrega una captura si cambia algo visible.
- Un tema por PR.
