# Privacy — Mandrake

*Español abajo.*

This describes the public instance of Mandrake at <https://mandrake.maniac75.com>. If you self-host, you are the operator.

- **Email and password.** Sent over HTTPS to the wizard server only to sign in to Stremio or Nuvio. They are used once and not stored.
- **Access token.** Used only while a request runs. If you tick "Remember account", it is stored in your browser encrypted with a non-exportable key kept in IndexedDB. Use it only on a personal device; "Forget saved account" removes it.
- **Remember my keys (optional).** If you tick it, your service keys are stored in your browser encrypted with the same non-exportable key as "Remember account". Anyone using that browser can reuse them, so use it only on a personal device; "Forget saved keys" removes them.
- **Draft of your choices.** The options you pick (language, services, toggles — never keys or passwords) are kept in your browser (`localStorage`) for up to 7 days so a reload does not lose them. "Start over" removes them.
- **Backups.** Before any change, the wizard creates a backup of your add-on list, encrypts it with AES-256-GCM using a key only the server holds, and gives it to your browser (`localStorage`, up to 8). The server keeps no copy. Backups can only be opened by this service and expire after 30 days. Add-on URLs can embed API keys (for example Debrid keys), so backups may contain them in encrypted form.
- **Service keys and passwords** (Debrid keys, Easynews username and password, Gemini, TMDB, MDBList…) go only into the AIOStreams and AIOMetadata configurations created for you. Optional SubDL and SubSource keys go to SubSense, which stores them encrypted in its add-on address; if you enable SubMaker with your Gemini key, the key goes to its configuration on ElfHosted. The wizard does not store them.
- **New AIOStreams credentials** created by the wizard are shown to you once and not stored.
- **AIOStreams edit password (only for "Check & update").** Sent over HTTPS to the wizard server only to read and update your AIOStreams configuration on its own server, then discarded. If you tick "Remember" or use "Remember in this browser to update it later", it is stored in your browser encrypted with the same non-exportable key as "Remember account", never on the server; "Forget it" removes it.
- **Logs.** The server writes no files. Error messages and, for Stremio↔Nuvio copies, a short record with a hashed account ID go to the platform's request logs. Passwords, tokens and keys are never logged.
- **Anonymous step counters.** For each wizard step the logs record only the step name, the app (Stremio or Nuvio), the country (two-letter code, no city), whether it worked, how long it took and, if it failed, a generic error type (for example "auth" or "timeout") plus a short code from a fixed list (which service answered, its HTTP status and a code such as "stremio_set_rejected"). No email, account, IP, key or error text. They are used to find where setups fail and are kept only as long as the platform's logs (a few days).
- **Anonymous screen counter.** When a wizard screen is shown, the logs record only its name (from a fixed list, such as "debrid" or "review"), the mode (Quick, Simple or Custom), the app and the country. No email, account, IP or key. On the plan screen it also records, the same way, that the plan was shown, that its technical details were opened and that the confirmation box was ticked. It shows on which screen people give up.
- **Stremio Pro profile PINs.** If a profile has a PIN, it is sent to Stremio only to open that profile and is kept only in the open page; it is never stored or logged.
- **No analytics cookies, ads or third-party trackers.**
- **Third parties.** Your requests reach Stremio, Nuvio, AIOStreams, AIOMetadata and the add-ons you choose, under their own policies.
- **PostersPlus (only if you pick it).** Your apps load poster images from postersplus.elfhosted.com, which receives the title's IMDb ID, like any image host.
- **Watchly (only if you tick it).** To build recommendations, the wizard sends Watchly (watchly.elfhosted.com, open source, run by ElfHosted) your Stremio session key or, in Nuvio, your Nuvio session for the chosen profile, plus your content language and, if you entered your own TMDB API key, that key (so its rows don't depend on a shared key). Watchly keeps that access to read your watch history, under its own policy. Your password is never sent. You can revoke it by changing your password or signing out of all sessions in the app.

There is nothing to delete on the server. To remove your backups, clear this site's data in your browser.

---

## Privacidad (español)

- **Correo y contraseña:** viajan por HTTPS al servidor del wizard sólo para iniciar sesión en Stremio o Nuvio. Se usan una vez y no se guardan.
- **Token de acceso:** si marcas «Recordar cuenta», queda en tu navegador cifrado con una clave no exportable. Úsalo sólo en un equipo personal.
- **Recordar mis claves (opcional):** si lo marcas, tus claves quedan en el navegador cifradas con la misma llave no exportable de «Recordar cuenta». Quien use ese navegador podrá reutilizarlas: úsalo sólo en un equipo personal. «Olvidar claves guardadas» las borra.
- **Borrador de lo elegido:** las opciones que eliges (idioma, servicios, casillas; nunca claves ni contraseñas) quedan en tu navegador hasta 7 días para no perderlas si la página se recarga. Se borran con «Empezar de cero».
- **Respaldos:** se cifran (AES-256-GCM) con una clave que sólo tiene el servidor y se guardan en tu navegador, no en el servidor. Sólo este servicio puede abrirlos y vencen a los 30 días.
- **Claves y contraseñas de servicios** (Debrid, usuario y contraseña de Easynews, Gemini, TMDB, MDBList…): van sólo a las configuraciones de AIOStreams y AIOMetadata que se crean para ti. Las claves opcionales de SubDL y SubSource van a SubSense, que las guarda cifradas en la dirección de su complemento; si activas SubMaker con tu clave de Gemini, esa clave va a su configuración en ElfHosted. El wizard no las guarda.
- **Credenciales nuevas de AIOStreams:** se muestran una vez y no se guardan.
- **Clave de edición de AIOStreams (sólo para «Revisar y actualizar»):** viaja por HTTPS al servidor del wizard sólo para leer y actualizar la configuración de tu AIOStreams en su propio servidor, y luego se descarta. Si marcas «Recordar» o usas «Recordar en este navegador para actualizarlo después», queda en tu navegador cifrada con la misma llave no exportable de «Recordar cuenta», nunca en el servidor. «Olvidarla» la borra.
- **Registros:** el servidor no escribe archivos. Errores y copias entre apps quedan en los registros de la plataforma con un identificador de cuenta en hash. Nunca contraseñas, tokens ni claves.
- **Contadores anónimos por paso:** de cada paso se registra sólo su nombre, la app (Stremio o Nuvio), el país (código de dos letras, sin ciudad), si funcionó, cuánto tardó y, si falló, un tipo de error genérico (por ejemplo «auth» o «timeout») más un código corto de una lista fija (qué servicio respondió, su código HTTP y un código como «stremio_set_rejected»). Sin correo, cuenta, IP, claves ni el texto del error. Sirven para encontrar dónde fallan las configuraciones y duran lo que duran los registros de la plataforma (unos días).
- **Contador anónimo de pantallas:** al mostrarse una pantalla del asistente se registra sólo su nombre (de una lista fija, como «debrid» o «review»), el modo (Rápido, Simple o Personalizado), la app y el país. Sin correo, cuenta, IP ni claves. En la pantalla del plan registra además, de la misma forma, que el plan se mostró, que se abrieron sus detalles técnicos y que se marcó la casilla de confirmación. Sirve para saber en qué pantalla se abandona.
- **Sin cookies de analítica, publicidad ni rastreadores.**
- **PostersPlus (sólo si lo eliges):** tus apps cargan los pósteres desde postersplus.elfhosted.com, que recibe el ID de IMDb del título, como cualquier servidor de imágenes.
- **PIN de perfiles de Stremio Pro:** si un perfil tiene PIN, se envía a Stremio sólo para abrir ese perfil y queda únicamente en la página abierta; nunca se guarda ni se registra.
- **Watchly (sólo si lo marcas):** para crear recomendaciones, el wizard le envía a Watchly (watchly.elfhosted.com, código abierto, operado por ElfHosted) la clave de sesión de Stremio o, en Nuvio, la sesión del perfil elegido, más el idioma del contenido y, si escribiste tu propia clave de API de TMDB, esa clave (para que sus filas no dependan de una clave compartida). Watchly conserva ese acceso para leer tu historial, según su propia política. Tu contraseña nunca se envía. Puedes revocarlo cambiando la contraseña o cerrando todas las sesiones en la app.
