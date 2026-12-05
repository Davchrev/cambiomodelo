# Seguimiento del cronograma

## Usar en una PC con Windows

1. Copia toda esta carpeta `app` a la PC de trabajo.
2. Instala Python 3 desde https://www.python.org/downloads/ si aún no está instalado. Durante la instalación, habilita la opción para agregar Python al PATH. Para instalar la dependencia la primera vez se necesita acceso a internet.
3. Copia tu archivo `Cronograma de actividades.xlsx` dentro de esta carpeta. Es indispensable para que la aplicación lea los datos.
4. Haz doble clic en `iniciar.bat`. La primera vez creará un entorno local e instalará la dependencia. Mantén abierta la ventana que aparece mientras uses la aplicación.
5. Abre http://127.0.0.1:8765 en el navegador. Para cerrar la aplicación, cierra la ventana o presiona Ctrl+C en ella.

La aplicación lee `Cronograma de actividades.xlsx` de esta misma carpeta. Mantén ese nombre y la estructura de sus hojas al actualizarlo. Los comentarios se guardan en `comentarios.db`; esta copia incluye los comentarios existentes al preparar la carpeta. Guarda una copia de respaldo del Excel y de la base de datos si necesitas conservar los cambios. Los comentarios quedan en esa PC y no se sincronizan automáticamente con otras copias.

Si el navegador se abre antes de que termine de iniciar el servidor, espera unos segundos y recarga la página. Si la instalación falla por restricciones de la PC o de la red de trabajo, pide apoyo al área de sistemas.
