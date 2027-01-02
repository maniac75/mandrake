// Wizard interface translations. Content language (#language) is independent.
(function(){
  'use strict';
  var entries = `
Qué hace Mandrake	What Mandrake does
Mandrake es un asistente gratuito que configura Stremio o Nuvio desde el navegador. Conectas tu cuenta, eliges tu idioma y tus complementos, revisas el plan y lo aplicas. Lo que instala queda en tu cuenta, así que aparece también en la tele y el teléfono donde uses esa misma cuenta.	Mandrake is a free wizard that sets up Stremio or Nuvio from your browser. You connect your account, pick your language and addons, check the plan and apply it. Everything is installed in your account, so it also shows up on any TV or phone signed in to that account.
Instala AIOStreams, que junta los enlaces de muchas fuentes en una sola lista, y AIOMetadata para las fichas y los catálogos. También puede agregar subtítulos, tráileres, Trakt y complementos en español.	It installs AIOStreams, which puts links from many sources in one list, and AIOMetadata for title details and catalogs. It can also add subtitles, trailers, Trakt and Spanish-language addons.
¿Necesito TorBox o Real-Debrid?	Do I need TorBox or Real-Debrid?
No. Un servicio Debrid es opcional y se paga aparte; suele cargar más rápido. Sin él, Mandrake usa fuentes gratuitas.	No. A Debrid service is optional and paid separately; it usually loads faster. Without one, Mandrake uses free sources.
¿Puedo volver atrás?	Can I undo the changes?
Sí. Antes de cambiar algo se guarda un respaldo cifrado en tu navegador, que puedes restaurar durante 30 días.	Yes. Before anything changes, an encrypted backup is saved in your browser. You can restore it for 30 days.
¿Sirve si ya tengo complementos instalados?	Does it work if I already have addons?
Sí. Antes de aplicar ves cuáles se agregan, se reemplazan o se conservan.	Yes. Before applying, you see which ones will be added, replaced or kept.
Todo está explicado en la	Everything is explained in the
guía para configurar Stremio y Nuvio	guide to setting up Stremio and Nuvio
1 es propio de Stremio y no se revisa.	1 belongs to Stremio itself and is not checked.
Este navegador no permite guardar la cuenta de forma cifrada.	This browser does not allow saving the account encrypted.
Falta la AuthKey	The AuthKey is missing
Conecta el perfil de Nuvio seleccionado para crear su respaldo.	Connect the selected Nuvio profile to create its backup.
Stremio no entregó un enlace. Prueba con correo y contraseña.	Stremio did not return a link. Try with email and password.
También se restauraron las colecciones de inicio de Nuvio.	The Nuvio home collections were restored too.
También volvió el orden del inicio que tenías.	The home order you had is back too.
Diferencias con el AIOStreams anterior	Differences from the previous AIOStreams
Colecciones de inicio de Nuvio: no se pudieron agregar	Nuvio home collections: could not be added
Colecciones de inicio de Nuvio: no aplica	Nuvio home collections: not applicable
En Nuvio verás además nuevas filas en el inicio: Ver ahora, Géneros, Décadas y más.	In Nuvio you will also see new home rows: Watch now, Genres, Decades and more.
sin AIOStreams instalado	no AIOStreams installed
nueva instalación	new installation
AIOStreams nuevo; el anterior no se modifica y su URL queda respaldada	new AIOStreams; the previous one is not changed and its URL stays in the backup
desconocida	unknown
COPIA CREADA Y VERIFICADA	BACKUP CREATED AND VERIFIED
Se creará el AIOStreams optimizado con Tamtaro y los Debrid seleccionados.	The optimized AIOStreams will be created with Tamtaro and the selected Debrid services.
Metadata, catálogos y posters.	Metadata, catalogs and posters.
Subtítulos multi-fuente.	Multi-source subtitles.
Proveedor adicional de subtítulos.	Additional subtitle provider.
No se pudo identificar la cuenta de Stremio	Could not identify the Stremio account
Stremio no devolvió un identificador de cuenta válido	Stremio did not return a valid account id
Ingresa el correo y la contraseña de tu cuenta Nuvio	Enter the email and password of your Nuvio account
Nuvio no devolvió una sesión válida	Nuvio did not return a valid session
Selecciona un perfil existente de Nuvio	Select an existing Nuvio profile
Nuvio no devolvió una cuenta válida	Nuvio did not return a valid account
Ingresa email y contraseña o pega una AuthKey de Stremio	Enter email and password or paste a Stremio AuthKey
Nuvio no devolvió los complementos del perfil	Nuvio did not return the profile's add-ons
AuthKey de Stremio inválida	Invalid Stremio AuthKey
Stremio no devolvió una colección válida de complementos	Stremio did not return a valid add-on list
Nuvio rechazó las colecciones	Nuvio rejected the collections
Nuvio rechazó los complementos	Nuvio rejected the add-ons
Stremio rechazó la colección	Stremio rejected the add-on list
El servidor no tiene configurada la clave de respaldos	The server has no backup key configured
Respaldo no válido o de una versión anterior. Crea uno nuevo.	Invalid backup or from an older version. Create a new one.
Respaldo no válido	Invalid backup
El respaldo fue alterado o no pertenece a este servidor	The backup was altered or does not belong to this server
Falta el respaldo	The backup is missing
No encontré el template Tamtaro Complete	The Tamtaro Complete template was not found
La plantilla AIOStreams no incluyó Debridio; no se aplicaron cambios.	The AIOStreams template did not include Debridio; no changes were applied.
AIOStreams no devolvió UUID/token	AIOStreams did not return a UUID/token
La instancia de AIOMetadata no ofrece clave TMDB ahora. Usa tu propia clave.	The AIOMetadata instance is not offering a TMDB key right now. Use your own key.
La instancia de AIOMetadata no ofrece clave TVDB ahora. Usa tu propia clave.	The AIOMetadata instance is not offering a TVDB key right now. Use your own key.
Servicio de clave no reconocido	Unknown key service
AIOMetadata no devolvió una URL de instalación	AIOMetadata did not return an install URL
SubSync no entregó su configuración	SubSync did not return its configuration
SubSync respondió un manifiesto inesperado	SubSync returned an unexpected manifest
SubSense no cifró la configuración	SubSense did not encrypt the configuration
SubSense respondió un manifiesto inesperado	SubSense returned an unexpected manifest
SubMaker no entregó su configuración	SubMaker did not return its configuration
SubMaker respondió un manifiesto inesperado	SubMaker returned an unexpected manifest
URL StremThru inválida	Invalid StremThru URL
Linkañol automático requiere TorBox o AllDebrid	Automatic Linkañol requires TorBox or AllDebrid
Latinobrid (requiere TorBox, Premiumize u Offcloud)	Latinobrid (requires TorBox, Premiumize or Offcloud)
Castellanobrid (requiere TorBox, Premiumize u Offcloud)	Castellanobrid (requires TorBox, Premiumize or Offcloud)
Linkañol no devolvió una URL de instalación	Linkañol did not return an install URL
Se reinstala con los idiomas elegidos.	It is reinstalled with the chosen languages.
SubSync está desactivado en el formulario.	SubSync is turned off in the form.
Nuvio no entregó una sesión renovable para Watchly	Nuvio did not return a renewable session for Watchly
Falta la sesión de Stremio para Watchly	The Stremio session for Watchly is missing
Watchly no devolvió una URL de instalación	Watchly did not return an install URL
El manifiesto de Watchly no es válido	The Watchly manifest is not valid
El respaldo ya no corresponde a esta cuenta o su colección cambió	The backup no longer matches this account, or its add-on list changed
Tus complementos cambiaron desde el respaldo. Creando uno nuevo antes de revisar…	Your add-ons changed since the backup. Creating a new one before reviewing…
La exportación AIOStreams no tiene una configuración válida	The AIOStreams export does not contain a valid configuration
La URL instalada no permite administrar AIOStreams desde el wizard	The installed URL does not allow managing AIOStreams from the wizard
Configuración no disponible	Configuration not available
Midnight exige la contraseña original de AIOStreams y rechaza el token de la URL	Midnight requires the original AIOStreams password and rejects the token in the URL
No se pudo autenticar con el token de la URL instalada	Could not authenticate with the token in the installed URL
El respaldo se creó pero no pasó la verificación de integridad	The backup was created but did not pass the integrity check
Primero crea y verifica el respaldo seguro	First create and verify the safe backup
Ese respaldo pertenece a otra cuenta de Stremio	That backup belongs to another Stremio account
Ese respaldo es antiguo. Crea un respaldo seguro nuevo antes de configurar	That backup is old. Create a new safe backup before configuring
La cuenta cambió después del respaldo. Vuelve a crear el respaldo antes de configurar	The account changed after the backup. Create the backup again before configuring
La lista de origen cambió desde la instalación. Revísala antes de copiar.	The source list changed since the installation. Review it before copying.
Nuvio contiene complementos cuyo manifiesto no responde. No se copiarán datos incompletos a Stremio.	Nuvio has add-ons whose manifest does not respond. Incomplete data will not be copied to Stremio.
Elige al menos un complemento para copiar	Choose at least one add-on to copy
El origen no contiene AIOStreams; no se copiará una lista incompleta.	The source has no AIOStreams; an incomplete list will not be copied.
No se pudo verificar el respaldo de la segunda cuenta	Could not verify the backup of the second account
La segunda cuenta cambió después del respaldo. Revisa el plan de nuevo.	The second account changed after the backup. Review the plan again.
La lista instalada no coincide con el plan	The installed list does not match the plan
Crea un respaldo nuevo de la colección actual antes de organizar	Create a new backup of the current add-on list before organizing
El orden de complementos no es válido	The add-on order is not valid
Selección de catálogos inválida	Invalid catalog selection
Catálogo no reconocido	Unknown catalog
Deja al menos un catálogo por complemento	Leave at least one catalog per add-on
Elige al menos otro perfil de Nuvio	Choose at least one other Nuvio profile
Este perfil todavía no tiene AIOStreams. Configúralo primero con el wizard.	This profile does not have AIOStreams yet. Set it up with the wizard first.
el perfil no quedó igual al de origen; se restauró su lista anterior	the profile did not end up matching the source; its previous list was restored
Falta el respaldo a restaurar	The backup to restore is missing
Ese respaldo pertenece a otra cuenta	That backup belongs to another account
El JSON no contiene una colección válida de complementos	The JSON does not contain a valid add-on list
El JSON contiene un complemento inválido	The JSON contains an invalid add-on
Ya no se mantiene; el wizard dejó de ofrecerlo.	No longer maintained; the wizard stopped offering it.
AIOStreams no respondió después de actualizar	AIOStreams did not respond after the update
Esta cuenta no tiene Watchly instalado.	This account does not have Watchly installed.
Esta cuenta no tiene AIOMetadata instalado.	This account does not have AIOMetadata installed.
No se pudo comprobar el cambio; tu respaldo quedó guardado.	Could not confirm the change; your backup was saved.
Los complementos cambiaron desde la revisión. Vuelve a revisar antes de quitar.	The add-ons changed since the review. Review again before removing.
Elige al menos un complemento repetido	Choose at least one duplicate add-on
La cuenta no quedó como se esperaba; tu respaldo quedó guardado y puedes restaurarlo.	The account did not end up as expected; your backup was saved and you can restore it.
Elige al menos un complemento para quitar	Choose at least one add-on to remove
Ninguno de los complementos elegidos se puede quitar	None of the chosen add-ons can be removed
No se pudieron quitar todos; tu respaldo quedó guardado.	Not all of them could be removed; your backup was saved.
✓ Respaldo de seguridad creado y verificado.	✓ Safety backup created and verified.
✗ No se pudo crear el respaldo automático. Al continuar podrás reintentarlo.	✗ The automatic backup couldn't be created. You can retry it when you continue.
Se instalaron	Installed
«Copiar a otro perfil» copia lo que ya tiene instalado este perfil, sin volver a instalar.	“Copy to another profile” copies what this profile already has installed, without installing again.
Esta cuenta no tiene otros perfiles de Stremio.	This account has no other Stremio profiles.
Stremio no entregó acceso a ese perfil. Revisa el PIN o que el perfil pueda tener complementos.	Stremio did not give access to that profile. Check the PIN and that the profile is allowed to have add-ons.
Ese perfil de Stremio ya no existe. Vuelve a conectar la cuenta.	That Stremio profile no longer exists. Connect the account again.
El PIN de ese perfil no es correcto.	That profile's PIN is not correct.
Elige un perfil distinto al de origen	Choose a profile other than the source one
¿En qué perfil de Stremio?	Which Stremio profile?
Todos los perfiles	All profiles
Usar este perfil	Use this profile
Usar todos los perfiles	Use all profiles
Escribe el PIN del perfil.	Type the profile PIN.
Se configura el perfil principal y, al terminar, la misma configuración se copia a los demás perfiles (con respaldo de cada uno). Todos usan las mismas conexiones de Trakt, Simkl y MyAnimeList; cada perfil recibe su propio Watchly.	The main profile is set up and, when it finishes, the same setup is copied to the other profiles (each one backed up first). All of them use the same Trakt, Simkl and MyAnimeList connections; each profile gets its own Watchly.
Los cambios se harán en este perfil. Al terminar podrás copiarlos a otro.	Changes will be made in this profile. When it finishes you can copy them to another one.
Otros perfiles	Other profiles
Copiando la configuración a los demás perfiles…	Copying the setup to the other profiles…
¿Usas otros perfiles de Stremio?	Do you use other Stremio profiles?
Copia esta configuración, completa o solo algunos complementos, a otro perfil. Antes se respalda ese perfil.	Copy this setup, whole or just some add-ons, to another profile. That profile is backed up first.
Copiar a otro perfil	Copy to another profile
Copiar lo visto a otro perfil	Copy watched history to another profile
Pasa las películas y episodios ya vistos de un perfil de Nuvio a otro. Solo agrega lo que falta.	Copies watched movies and episodes from one Nuvio profile to another. It only adds what is missing.
Lo que ya viste no se copia con esto.	This does not copy what you have already watched.
Marca como vistas en un perfil las películas y episodios que ya viste en otro. Solo agrega lo que falta: no borra ni cambia nada de lo que ese perfil ya tenía.	Marks the movies and episodes you watched in one profile as watched in another. It only adds what is missing: nothing that profile already had is removed or changed.
Copiar lo visto en	Copy what was watched in
Agregarlo a	Add it to
No incluye lo que está a medias en «Seguir viendo» ni la biblioteca. Si ese perfil toma el historial de Trakt, Simkl o MDBList, Nuvio mostrará el de ese servicio y no esta copia.	It does not include what is half-watched in “Continue Watching” or the library. If that profile gets its history from Trakt, Simkl or MDBList, Nuvio will show that service's history instead of this copy.
Títulos	Titles
Cómo verlo en Nuvio	How to see it in Nuvio
Cierra y vuelve a abrir Nuvio, entra a ese perfil y abre uno de estos títulos. Una película copiada muestra el botón «Marcar como no visto»; en una serie, los episodios copiados llevan ✓. Nuvio no tiene una lista con todo lo visto.	Close and reopen Nuvio, go into that profile and open one of these titles. A copied movie shows the “Mark as unwatched” button; in a series, the copied episodes have a ✓. Nuvio has no list of everything watched.
1 episodio	1 episode
Deshacer esta copia	Undo this copy
Puedes deshacerla mientras no cierres ni recargues esta página.	You can undo it as long as you don't close or reload this page.
Deshaciendo…	Undoing…
Leyendo…	Reading…
Elige dos perfiles distintos.	Choose two different profiles.
Nuvio no devolvió el historial del perfil	Nuvio did not return the profile's history
El historial de ese perfil es demasiado grande para copiarlo desde aquí	That profile's history is too large to copy from here
Copiar lo visto solo funciona con Nuvio	Copying watched history only works with Nuvio
Nuvio rechazó lo visto	Nuvio rejected the watched history
Lo que ya viste en Stremio (opcional)	What you already watched in Stremio (optional)
Marca como vistas en ese perfil de Nuvio las películas y episodios que ya viste en Stremio. Solo agrega lo que falta: no borra nada en Nuvio y Stremio no se modifica.	Marks the movies and episodes you watched in Stremio as watched in that Nuvio profile. It only adds what is missing: nothing is removed in Nuvio and Stremio is not changed.
Ver qué se pasará	See what will be brought over
Esta cuenta de Stremio no tiene nada marcado como visto que se pueda pasar.	This Stremio account has nothing marked as watched that can be brought over.
Conecta la cuenta de Stremio de donde quieres traer lo visto	Connect the Stremio account you want to bring the watched history from
Stremio no devolvió la biblioteca de la cuenta	Stremio did not return the account's library
Lista de series no válida	Invalid list of series
No hay nada visto en Stremio para pasar	There is nothing watched in Stremio to bring over
El historial de esa cuenta es demasiado grande para copiarlo desde aquí	That account's history is too large to copy from here
Nuvio rechazó el cambio	Nuvio rejected the change
No hay nada que deshacer	There is nothing to undo
Elige el perfil de destino	Choose the target profile
Perfil	Profile
PIN del perfil	Profile PIN
Elige qué complementos copiar	Choose which add-ons to copy
Todos	All
Ninguno	None
Cargando tus complementos…	Loading your add-ons…
Copia	Copy
Copiando…	Copying…
Lo que ya tenían esos perfiles y no es parte de esta configuración se conservó. Cierra y vuelve a abrir Stremio en cada perfil.	Whatever those profiles already had that is not part of this setup was kept. Close and reopen Stremio in each profile.
✓ Trakt ya está conectado a tu cuenta de Stremio.	✓ Trakt is already connected to your Stremio account.
Trakt todavía no está conectado a tu cuenta de Stremio.	Trakt is not connected to your Stremio account yet.
Conectar Trakt	Connect Trakt
Ya lo autoricé, comprobar	I authorized it, check
Marca al menos uno.	Tick at least one.
Una de las claves que usa AIOMetadata está marcada con ✗ arriba. Corrígela antes de actualizar.	One of the keys AIOMetadata uses is marked with ✗ above. Fix it before updating.
¿Actualizar AIOMetadata? Se crea uno nuevo con lo elegido y reemplaza al actual. Antes se guarda un respaldo.	Update AIOMetadata? A new one is created with your choices and replaces the current one. A backup is saved first.
Todavía no aparece conectado. Termina la autorización en la pestaña de Trakt y vuelve a comprobar.	It doesn't show as connected yet. Finish authorizing in the Trakt tab and check again.
Trakt en Nuvio se conecta dentro de la app	In Nuvio, Trakt is connected inside the app
abrir subtitlesync.stream	open subtitlesync.stream
¿Tienes respaldos creados antes del 28-nov-2026? Siguen en la dirección anterior hasta el 28-dic-2026:	Have backups made before 28 Nov 2026? They stay at the previous address until 28 Dec 2026:
abrir la dirección anterior	open the previous address
Cerrar	Close
Creando el respaldo de seguridad de tus complementos…	Creating the safety backup of your add-ons…
Terminando el respaldo…	Finishing the backup…
Se instalarán	Will install
complementos configurados por el wizard.	add-ons configured by the wizard.
complementos configurados por el wizard (modo gratuito, sin Debrid).	add-ons configured by the wizard (free mode, no Debrid).
Se quitarán	Will remove
complementos repetidos, caídos o reemplazados.	duplicate, broken or replaced add-ons.
Tienes	You have
complementos que no son parte de la configuración recomendada.	add-ons that aren't part of the recommended setup.
complemento que no es parte de la configuración recomendada.	add-on that isn't part of the recommended setup.
WatchHub: se conserva porque no marcaste «Quitar WatchHub».	WatchHub: kept because you did not tick “Remove WatchHub”.
son demasiados catálogos para Stremio. Desmarca algunos grupos en «Catálogos de inicio» y vuelve a aplicar	too many catalogs for Stremio. Untick some groups under “Home catalogs” and apply again
Los que marques abajo se conservan; los que no marques se quitan.	The ones you tick below are kept; the rest are removed.
Todo lo que tienes hoy quedó en el	Everything you have today is in the
respaldo verificado	verified backup
: puedes volver atrás cuando quieras desde «Respaldo y restauración», en el paso 1.	: you can go back anytime from “Backup and restore”, in step 1.
Detalles técnicos	Technical details
Tus otros complementos: marca los que quieres conservar	Your other add-ons: tick the ones to keep
Los marcados se vuelven a agregar con su misma configuración. Los que no marques se quitan, pero siguen en tu respaldo. Si hay variantes con el mismo ID, elige sólo una.	Ticked ones are added back with the same configuration. Unticked ones are removed but stay in your backup. If there are variants with the same ID, pick only one.
↗ Extra opcional: Subtitle Sync	↗ Optional extra: Subtitle Sync
Abrir subtitlesync.stream	Open subtitlesync.stream
Mandrake es gratis y lo mantengo yo: arreglo los complementos que se caen y pruebo nuevos. Si te sirvió, un aporte ayuda a que siga así.	Mandrake is free and I maintain it myself: I fix add-ons that break and test new ones. If it helped you, a tip helps keep it that way.
☕ Apoyar en Ko-fi	☕ Support on Ko-fi
♥ GitHub Sponsors	♥ GitHub Sponsors
Se actualizan desde su misma dirección: tus claves y ajustes no cambian. Antes se guarda un respaldo.	They're updated from their same address: your keys and settings don't change. A backup is saved first.
Catálogos o funciones nuevas	New catalogs or features
Actualizar los marcados (con respaldo)	Update the ticked ones (with backup)
✓ Todos tus complementos están en su versión más reciente.	✓ All your add-ons are on their latest version.
Nuvio lee la versión al día de cada complemento por sí solo.	Nuvio reads each add-on's current version by itself.
AIOStreams: ponerlo al día	AIOStreams: bring it up to date
Aplica la configuración más reciente del wizard (plantilla Tamtaro y ajustes) conservando tus servicios Debrid y sus claves. Necesita la clave de edición de tu AIOStreams; el wizard no la guarda.	Applies the wizard's latest configuration (Tamtaro template and settings) while keeping your Debrid services and their keys. It needs your AIOStreams edit password; the wizard doesn't store it.
Recordar en este navegador para la próxima vez (cifrado)	Remember in this browser for next time (encrypted)
Usar la guardada en el navegador	Use the one saved in the browser
Ver qué cambia	See what changes
Actualizar AIOStreams	Update AIOStreams
Actualizando…	Updating…
2 · Preferencias	2 · Preferences
3 · Subtítulos	3 · Subtitles
Fichas y pósteres	Titles and posters
Seguimiento y recomendaciones	Tracking and recommendations
Extras	Extras
4 · Revisa y aplica los cambios	4 · Review and apply changes
Respaldo de tu cuenta	Your account backup
Respaldo y restauración	Backup and restore
← Atrás	← Back
Recomendado: tu clave y tu token gratuitos de TMDB.	Recommended: your free TMDB key and token.
¿Cuánto quieres decidir?	How much do you want to decide?
Simple	Simple
Personalizado	Custom
Sólo lo esencial: idioma, Debrid y tu clave gratuita de TMDB. Lo demás queda con los valores recomendados.	Just the essentials: language, Debrid and your free TMDB key. Everything else stays on the recommended settings.
Los subtítulos ya vienen incluidos (SubSense y OpenSubtitles), sin claves. ¿Quieres más, sobre todo en español latino?	Subtitles are already included (SubSense and OpenSubtitles), no keys needed. Want more?
Agrega las claves gratuitas de SubDL y SubSource	Add the free SubDL and SubSource keys
Cómo obtenerlos (gratis, 2 minutos)	How to get them (free, 2 minutes)
Recuperamos lo que habías elegido en este navegador (sin claves).	We restored what you had chosen in this browser (no keys).
Empezar de cero	Start over
¿Qué quieres hacer?	What would you like to do?
Instalación rápida →	Quick install →
Paso a paso →	Step by step →
Eliges idioma y Debrid en una sola pantalla; lo demás queda con lo recomendado. Antes de instalar ves el plan.	Pick your language and Debrid on a single screen; everything else uses the recommended settings. You see the plan before anything is installed.
Instalación rápida	Quick install
Elige el idioma y tu Debrid. Todo lo demás queda con lo recomendado: subtítulos, fichas y catálogos. Antes de instalar verás el plan y nada cambia hasta que lo apruebes.	Choose your language and your Debrid. Everything else uses the recommended settings: subtitles, titles and catalogs. Before installing you'll see the plan, and nothing changes until you approve it.
Prefiero elegir paso a paso	I'd rather go step by step
Ver el plan →	See the plan →
Marcar en Simkl lo que termines de ver en Stremio	Mark on Simkl what you finish watching in Stremio
Marcar en MyAnimeList el anime que termines de ver en Stremio	Mark on MyAnimeList the anime you finish watching in Stremio
Lo que agregues a tu biblioteca de Stremio pasa a «Por ver»	What you add to your Stremio library goes to “Plan to watch”
Así tus listas se llenan solas: lo que terminas de ver queda marcado (una serie empezada pasa a «Viendo») y lo que guardas en la biblioteca, a «Por ver». Cuenta como visto pasado el 80 % del video. Funciona con la app de Stremio; en Nuvio no está comprobado. Si Simkl ya registra por su cuenta lo que ves en Stremio, desmarca la casilla de Simkl para no anotarlo dos veces.	Your lists fill themselves: what you finish watching gets marked (a series you started goes to “Watching”) and what you save to your library goes to “Plan to watch”. It counts as watched past 80% of the video. Works with the Stremio app; not verified in Nuvio. If Simkl already records what you watch in Stremio on its own, untick the Simkl box so it isn't logged twice.
Sin TMDB.	No TMDB.
La instalación rápida no pide la clave gratuita de TMDB. Sin ella, AIOStreams no comprueba que cada video sea de la película o serie que buscas, así que a veces puede aparecer un resultado equivocado. Si te pasa, agrégala después desde «Revisar y actualizar» o elige «Paso a paso».	Quick install doesn't ask for the free TMDB key. Without it, AIOStreams doesn't check that each video belongs to the movie or show you're looking for, so a wrong result may sometimes show up. If that happens, add it later from “Check & update” or choose “Step by step”.
Configura tu cuenta paso a paso: idioma, fuentes, subtítulos y fichas. Nada cambia hasta el último paso.	Set up your account step by step: language, sources, subtitles and titles. Nothing changes until the last step.
¿Ya la configuraste antes? Revisa que tus complementos respondan y ponlos al día, sin empezar de nuevo.	Already set it up before? Check that your addons respond and bring them up to date, without starting over.
Creando un respaldo nuevo antes de revisar…	Creating a new backup before reviewing…
Respaldando…	Backing up…
No se pudo crear el respaldo. Ábrelo desde «Respaldo y restauración», en el paso 1, y vuelve a intentar.	The backup could not be created. Open it from “Backup and restore”, in step 1, and try again.
Vas a preparar una nueva aplicación y esta pantalla, con las credenciales de AIOStreams, se cerrará. ¿Ya las guardaste?	You are about to prepare a new setup and this screen, with the AIOStreams credentials, will close. Have you saved them?
Reintentar lo que faltó	Retry what was missing
Terminando la instalación…	Finishing the installation…
Algunos servicios tardaron en responder. El wizard los está instalando ahora; no tienes que hacer nada.	Some services were slow to answer. The wizard is installing them now; you do not need to do anything.
Instalando lo que faltaba…	Installing what was missing…
Esperando unos segundos para volver a intentar…	Waiting a few seconds before trying again…
✓ Instalación completa	✓ Installation complete
Quedó instalado todo lo que elegiste.	Everything you chose is now installed.
Todo lo que elegiste ya está instalado.	Everything you chose is already installed.
Faltó instalar	Still missing
Estos servicios no están respondiendo ahora. Lo demás quedó instalado y funciona. Puedes reintentar más tarde sin cerrar esta página: sólo se agregan los que faltan, con respaldo previo.	These services are not answering right now. Everything else is installed and working. You can retry later without closing this page: only the missing ones are added, after a backup.
⚠ No responde en este momento, así que no se puede instalar ahora. Prueba más tarde.	⚠ Not answering right now, so it cannot be installed now. Try later.
Comprobando servicios…	Checking services…
Reintentando…	Retrying…
Consultando otra vez los servicios que faltaron…	Asking the missing services again…
SubSense con tus claves de SubDL/SubSource (quedó la versión básica, sin ellas)	SubSense with your SubDL/SubSource keys (the basic version was installed, without them)
SubSense con inglés de respaldo (quedó la versión básica)	SubSense with English as a fallback (the basic version was installed)
Probar de nuevo	Test again
Buscando una película conocida en tu configuración nueva… (puede tardar hasta medio minuto)	Looking up a well-known movie in your new setup… (it can take up to half a minute)
ⓘ No se encontró AIOStreams entre tus complementos.	ⓘ AIOStreams was not found among your addons.
⚠ AIOStreams tardó demasiado en responder. Suele pasar la primera vez: prueba de nuevo en un minuto.	⚠ AIOStreams took too long to answer. That is common the first time: test again in a minute.
⚠ AIOStreams no respondió a la prueba. Prueba de nuevo en un minuto.	⚠ AIOStreams did not answer the test. Test again in a minute.
Crea una cuenta gratuita en	Create a free account at
y confirma tu correo.	and confirm your email.
Configuración → API ↗	Settings → API ↗
y pide una clave de tipo «Developer» (uso personal).	and request a “Developer” key (personal use).
Acepta las condiciones y completa el formulario; en la descripción basta decir que es para uso personal.	Accept the terms and fill in the form; in the description it is enough to say it is for personal use.
Copia «API Key» y «API Read Access Token» y pégalos aquí arriba.	Copy “API Key” and “API Read Access Token” and paste them above.
¿Prefieres no hacerlo ahora? Déjalos vacíos y continúa: todo funciona, salvo que AIOStreams no comprobará que cada resultado sea el título correcto. Puedes agregarlos después con «Revisar y actualizar».	Rather not do it now? Leave them empty and continue: everything works, except AIOStreams will not check that each result is the right title. You can add them later with “Check & update”.
Este sitio usa TMDB y las API de TMDB, pero no está avalado, certificado ni aprobado de otro modo por TMDB.	This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.
Verás todas las opciones, ordenadas por tema.	You'll see every option, grouped by topic.
Traducción con IA para SubMaker (Gemini)	AI translation for SubMaker (Gemini)
Con una clave gratuita de Google AI Studio, SubMaker traduce con IA («Make …») cuando no hay subtítulos en tu idioma; tarda 1 a 3 minutos. Sin clave, sólo busca. Es la misma clave de «Búsqueda con IA»: basta escribirla una vez.	With a free Google AI Studio key, SubMaker translates with AI (“Make …”) when there are no subtitles in your language; it takes 1 to 3 minutes. Without a key it only searches. It is the same key as “AI search”: enter it once.
Más fuentes para SubSense: SubDL y SubSource	More sources for SubSense: SubDL and SubSource
Claves gratuitas que suman muchos subtítulos en español latino. Créalas en	Free keys that add many more subtitles, including Latin American Spanish. Create them at
y	and
; SubSense las guarda cifradas. En SubSource, crea tu cuenta («Create Account») y abre la pestaña «API» de tu panel para ver la clave.	; SubSense stores them encrypted. On SubSource, create your account (“Create Account”) and open the “API” tab of your dashboard to see the key.
Clave de SubDL	SubDL key
Clave de SubSource	SubSource key
Más subtítulos y traducción con IA (Gemini).	More subtitles and AI translation (Gemini).
Más subtítulos de otras fuentes.	More subtitles from other sources.
TheTVDB ya no entrega claves a usuarios particulares: la integrada basta. Usa la propia solo si ya tienes una.	TheTVDB no longer gives keys to individual users: the built-in one is enough. Use your own only if you already have one.
Mis claves en TheTVDB ↗	My TheTVDB keys ↗
Con la clave integrada, tu AIOStreams queda sin TMDB y no puede comprobar que cada resultado sea el título correcto. Recomendado: usa tu propia clave (gratis, 2 minutos).	With the built-in key, your AIOStreams has no TMDB and can't check that each result is the right title. Recommended: use your own key (free, 2 minutes).
Clave de API de TMDB (la corta, 32 caracteres)	TMDB API key (the short one, 32 characters)
Token de acceso de lectura de TMDB (el largo, empieza con «eyJ»)	TMDB read access token (the long one, starts with “eyJ”)
Los dos están en la misma página de TMDB. AIOMetadata usa la clave y AIOStreams usa los dos.	Both are on the same TMDB page. AIOMetadata uses the key and AIOStreams uses both.
Claves de TMDB (si AIOStreams te las pide)	TMDB keys (if AIOStreams asks for them)
Déjalas en blanco para conservar las que ya tiene. Están en	Leave them blank to keep the ones it has. They're on
tu página de API de TMDB ↗	your TMDB API page ↗
Clave de API (la corta)	API key (the short one)
Token de lectura (el largo, «eyJ…»)	Read access token (the long one, “eyJ…”)
TMDB: falta. Sin TMDB, AIOStreams no comprueba que cada resultado sea el título correcto; agrégalas arriba en «Claves de TMDB»	TMDB: missing. Without TMDB, AIOStreams doesn't check that each result is the right title; add them above under “TMDB keys”
Ese no es el token de lectura: el token es el largo, que empieza con «eyJ».	That's not the read access token: the token is the long one, starting with “eyJ”.
La clave de API de TMDB no tiene el formato esperado (la corta, de 32 caracteres).	The TMDB API key doesn't look right (it's the short one, 32 characters).
El token de lectura de TMDB no tiene el formato esperado (el largo, que empieza con «eyJ»).	The TMDB read access token doesn't look right (it's the long one, starting with “eyJ”).
Ver detalle	See details
✓ 1 complemento actualizado	✓ 1 add-on updated
Ya estaban al día.	They were already up to date.
Se conservó el AIOMetadata que ya tenías.	The AIOMetadata you already had was kept.
Su servidor rechazó la clave compartida de TMDB, así que no se aplicaron los cambios de idioma, catálogos ni seguimiento. Para aplicarlos, agrega tu clave gratuita de TMDB y vuelve a instalar.	Its server rejected the shared TMDB key, so the language, catalog and tracking changes were not applied. To apply them, add your free TMDB key and install again.
Las colecciones de inicio de Nuvio no se cambiaron.	The Nuvio home collections were not changed.
el respaldo no pudo guardar las colecciones que tenías, así que no se cambiaron	the backup could not save the collections you had, so they were not changed
El respaldo no pudo guardar las colecciones que tenías, así que no se cambiaron.	The backup could not save the collections you had, so they were not changed.
el respaldo no pudo guardar el orden que tenías, así que no se cambió	the backup could not save the order you had, so it was not changed
Sus colecciones no se cambiaron porque no se pudieron leer.	Its collections were not changed because they could not be read.
Watchly se volvió a conectar, pero sigue sin acceso a tu historial. Inténtalo de nuevo en unos minutos.	Watchly was connected again, but it still has no access to your history. Try again in a few minutes.
No se encontraron versiones nuevas.	No new versions were found.
No se pudo confirmar la restauración automática; comprueba el perfil antes de reintentar.	The automatic restore could not be confirmed; check the profile before trying again.
el perfil no quedó igual al de origen.	the profile did not end up matching the source.
✓ No hay complementos caídos ni retirados.	✓ No broken or retired add-ons.
Nuvio lee la versión al día de cada complemento por sí solo: no hace falta actualizar.	Nuvio reads each add-on's current version by itself: no update needed.
Los complementos cambiaron desde la revisión. Vuelve a revisar antes de actualizar.	Your add-ons changed since the check. Check again before updating.
Elige al menos un complemento para actualizar	Pick at least one add-on to update
Stremio no guardó todas las actualizaciones; tu respaldo quedó guardado.	Stremio didn't save every update; your backup is saved.
Esta cuenta no tiene AIOStreams instalado.	This account doesn't have AIOStreams installed.
Este AIOStreams está en un servidor que el wizard no puede administrar.	This AIOStreams is on a server the wizard can't manage.
Falta la contraseña (clave de edición) de AIOStreams.	The AIOStreams password (edit password) is missing.
Ese UUID no corresponde al AIOStreams instalado en esta cuenta.	That UUID doesn't match the AIOStreams installed on this account.
AIOStreams rechazó la contraseña. Revísala e inténtalo de nuevo.	AIOStreams rejected the password. Check it and try again.
AIOStreams no entregó su configuración.	AIOStreams didn't return its configuration.
¿Actualizar AIOStreams con la configuración más reciente? Tus servicios y claves se conservan, y antes se guarda un respaldo.	Update AIOStreams to the latest configuration? Your services and keys are kept, and a backup is saved first.
Olvidarla	Forget it
Escribe la clave de edición que Mandrake te mostró al crear tu AIOStreams (o usa la guardada en el navegador).	Enter the edit password Mandrake showed you when it created your AIOStreams (or use the one saved in the browser).
✓ Clave tomada del navegador.	✓ Password taken from the browser.
El navegador no tiene una clave guardada para este AIOStreams.	The browser has no saved password for this AIOStreams.
Escribe la clave de edición de AIOStreams.	Enter the AIOStreams edit password.
Clave olvidada en este navegador.	Password forgotten in this browser.
Recordado en este navegador ✓	Remembered in this browser ✓
Quedó cifrado en este navegador. Para actualizar AIOStreams después, conecta tu cuenta y pulsa «Revisar y actualizar».	Saved encrypted in this browser. To update AIOStreams later, connect your account and tap “Check & update”.
Este navegador no permitió guardarlo cifrado.	This browser didn't allow saving it encrypted.
La misma dirección de AIOStreams: no hay que reinstalar nada. Antes se guarda un respaldo.	Same AIOStreams address: nothing to reinstall. A backup is saved first.
Recordar mis claves en este navegador	Remember my keys in this browser
Olvidar claves guardadas	Forget saved keys
Claves guardadas en este navegador.	Keys saved in this browser.
Este navegador no permitió guardar las claves cifradas.	This browser did not allow saving the encrypted keys.
Claves olvidadas en este navegador.	Keys forgotten in this browser.
Se cargaron tus claves guardadas en este navegador.	Your keys saved in this browser were loaded.
No se pudieron recuperar las claves guardadas. Ingrésalas de nuevo.	Could not recover the saved keys. Enter them again.
¿Olvidar las claves guardadas en este navegador?	Forget the keys saved in this browser?
Punto de partida	Starting point
Recomendada	Recommended
Mínima	Minimal
Completa	Full
Solo HTTP	HTTP only
Lo probado para la mayoría. Puedes ajustar cada opción después.	What works for most people. You can adjust every option afterwards.
Lo justo: AIOStreams, AIOMetadata y subtítulos, con pocas filas en el inicio.	Just the essentials: AIOStreams, AIOMetadata and subtitles, with few home rows.
Todo lo recomendado más anime, fuentes adicionales y más filas en el inicio.	Everything recommended plus anime, extra sources and more home rows.
Sin torrents: sólo fuentes HTTP gratuitas. No necesitas Debrid y nadie ve tu IP, pero hay menos resultados.	No torrents: free HTTP sources only. No Debrid needed and nobody sees your IP, but there are fewer results.
Cambiaste el punto de partida: revisa nuevamente el plan.	You changed the starting point: review the plan again.
Búsqueda con IA (Gemini)	AI search (Gemini)
Busca escribiendo lo que quieres ver, por ejemplo «película de terror en un barco». Necesita una clave gratuita de Google AI Studio, que también sirve para SubMaker.	Search by describing what you want, like “horror movie on a ship”. It needs a free Google AI Studio key, which also works for SubMaker.
Clave de Gemini (opcional)	Gemini key (optional)
Google rechazó la clave de Gemini.	Google rejected the Gemini key.
Clave de Gemini verificada.	Gemini key verified.
Elige qué grupos de filas quieres ver en el inicio y en qué orden.	Choose which groups of rows you want on your home screen, and in what order.
Tendencias y novedades	Trending and new
Plataformas de streaming	Streaming services
Géneros	Genres
Top 10 por plataforma	Top 10 per service
Lo mejor de cada década	Best of each decade
Estudios	Studios
Por país	By country
Temáticas	Themes
Anime (MyAnimeList)	Anime (MyAnimeList)
Cambiaste los catálogos: revisa nuevamente el plan.	You changed the catalogs: review the plan again.
Restablecer la cuenta	Reset the account
Deja sólo los complementos oficiales de Stremio, como una cuenta recién creada. Tu respaldo permite volver atrás.	Leaves only Stremio's official addons, like a brand-new account. Your backup lets you go back.
Restablecer cuenta	Reset account
Restableciendo…	Resetting…
La cuenta cambió. Crea un nuevo respaldo antes de configurar.	The account changed. Create a new backup before setting it up.
Crea un respaldo nuevo de la colección actual antes de restablecer	Create a new backup of the current addons before resetting
La app no confirmó el restablecimiento	The app did not confirm the reset
Patrón propio (PostersPlus privado u otro)	Custom pattern (private PostersPlus or other)
Patrón de URL de pósteres	Poster URL pattern
Pega el patrón que entrega el configurador de tu servicio para AIOMetadata. Debe empezar con https:// e incluir un identificador como {imdb_id} o {tmdb_id}. Si trae claves, quedan sólo en tu AIOMetadata.	Paste the pattern your service's configurator gives you for AIOMetadata. It must start with https:// and include an ID such as {imdb_id} or {tmdb_id}. Any keys in it stay only in your AIOMetadata.
¿Más estilos y ajustes? PostersPlus privado ↗	More styles and settings? Private PostersPlus ↗
Pega el patrón de URL de tu servicio de pósteres.	Paste your poster service's URL pattern.
El patrón debe empezar con https://.	The pattern must start with https://.
Falta un identificador del título, como {imdb_id} o {tmdb_id}.	A title ID such as {imdb_id} or {tmdb_id} is missing.
✓ El patrón tiene el formato esperado.	✓ The pattern looks right.
Cambiaste los pósteres: revisa nuevamente el plan.	You changed the posters: review the plan again.
El patrón de pósteres debe empezar con https:// e incluir un identificador como {imdb_id} o {tmdb_id}.	The poster pattern must start with https:// and include an ID such as {imdb_id} or {tmdb_id}.
Contraseña de Easynews	Easynews password
Usuario de Easynews	Easynews username
Usuario	Username
Crear cuenta de Easynews ↗	Create an Easynews account ↗
Ingresa la contraseña de Easynews.	Enter your Easynews password.
Easynews se suma a un servicio Debrid de torrents: agrega uno, o usa el modo gratuito.	Easynews works alongside a torrent Debrid service: add one, or use free mode.
Easynews se suma a un servicio Debrid de torrents: agrega uno, o usa el modo gratuito	Easynews works alongside a torrent Debrid service: add one, or use free mode
Debridio no funciona sólo con Offcloud: agrega otro servicio Debrid o deja vacía la clave de Debridio.	Debridio does not work with Offcloud alone: add another Debrid service or leave the Debridio key empty.
Debridio rechazó la clave o la suscripción no está activa.	Debridio rejected the key or the subscription is not active.
Clave y suscripción de Debridio activas.	Debridio key and subscription are active.
Pósteres con notas	Posters with ratings
Pósteres normales	Regular posters
PostersPlus (gratis, sin clave)	PostersPlus (free, no key)
RPDB (con mi propia clave)	RPDB (with my own key)
Pósteres con nota, género y premios, de la instancia pública y gratuita de PostersPlus (ElfHosted). Sólo recibe el ID de cada título.	Posters with rating, genre and awards from the free public PostersPlus instance (ElfHosted). It only receives each title's ID.
Estilo	Style
Barra con franja	Bar with sash
Barra con muesca	Bar with notch
Barra de color según nota, con franja	Rating-colored bar with sash
Barra de color según nota, con muesca	Rating-colored bar with notch
Limpio con franja	Clean with sash
Limpio con muesca	Clean with notch
Minimalista teñido con franja	Tinted minimalist with sash
Minimalista teñido con muesca	Tinted minimalist with notch
Arte original, mínimo con franja	Original art, minimal with sash
Arte original, barra con muesca	Original art, bar with notch
Vista previa del estilo	Style preview
Ver estilos en PostersPlus ↗	See styles on PostersPlus ↗
TMDB y TVDB pueden usar las claves internas de la instancia, sin mostrarlas ni guardarlas en el wizard. PostersPlus es gratis; RPDB requiere una clave propia.	TMDB and TVDB can use the instance's built-in keys, without showing or storing them in the wizard. PostersPlus is free; RPDB needs your own key.
Cambiaste el estilo de pósteres: revisa nuevamente el plan.	You changed the poster style: review the plan again.
Sellos de calidad en la lista de fuentes (opcional)	Quality badges in the sources list (optional)
Nuvio puede mostrar sellos (4K, Dolby Vision, Atmos, idioma) en cada fuente, con un paquete de la comunidad.	Nuvio can show badges (4K, Dolby Vision, Atmos, language) on each source, using a community pack.
Arma tu paquete en	Build your pack on
y copia el enlace.	and copy the link.
En Nuvio, abre Perfil › Diseño › Fuentes.	In Nuvio, open Profile › Layout › Streams.
Pega el enlace en «Fusion badge URLs» y borra la caché.	Paste the link into “Fusion badge URLs” and clear the cache.
Por defecto se usan los del idioma principal (en español, el audio original va primero). Suma otros idiomas y ordénalos: el primero es el preferido. La versión original, multi y dual se siguen mostrando.	By default the main language is used (for Spanish, original audio comes first). Add other languages and order them: the first is preferred. Original, multi and dual versions are still shown.
Audio, en orden de preferencia	Audio, in order of preference
Subtítulos, en orden de preferencia	Subtitles, in order of preference
Agregar idioma de audio	Add audio language
Agregar idioma de subtítulos	Add subtitle language
+ Agregar	+ Add
Volver a los del idioma principal	Reset to the main language
↑ Subir	↑ Move up
↓ Bajar	↓ Move down
¿Usas Trakt? Conéctalo arriba, en esta misma página, para sincronizar lo que ves entre apps y mejorar las recomendaciones.	Use Trakt? Connect it above, on this same page, to sync what you watch across apps and improve recommendations.
Cambiaste los idiomas: revisa nuevamente el plan.	You changed the languages: review the plan again.
Cambiaste las recomendaciones: revisa nuevamente el plan.	You changed the recommendations: review the plan again.
Watchly instalado.	Watchly installed.
Watchly no respondió	Watchly did not respond
, así que se conservó el Watchly que ya tenías. Puedes volver a intentarlo más tarde.	, so the Watchly you already had was kept. You can try again later.
Watchly no respondió y no se instaló.	Watchly did not respond and was not installed.
El resto quedó configurado. Puedes intentarlo más tarde repitiendo el wizard con Watchly marcado.	Everything else was set up. You can try again later by running the wizard with Watchly checked.
Películas	Movies
Series	Series
Esperando que autorices en la pestaña de Trakt… se detecta solo.	Waiting for you to authorize in the Trakt tab… it's detected automatically.
No detecté la autorización. Si ya la diste, aprieta «Ya lo autoricé, comprobar».	I didn't detect the authorization. If you already gave it, press “I authorized it, check”.
Watchly se vuelve a conectar con tu cuenta y el idioma elegido.	Watchly is reconnected to your account and chosen language.
Recomendaciones personalizadas según lo que ves.	Personalized recommendations based on what you watch.
La app no confirmó el orden y los catálogos	The app did not confirm the order and catalogs
Idioma de la página	Page language
Volver al inicio	Back to start
Guía de uso ↗	User guide ↗
Novedades	What’s new
¿Primera vez? Lee la	First time? Read the
guía de uso	user guide
(5 minutos) para sacarle el máximo provecho.	(5 minutes) to get the most out of it.
Más apps de maniac75 ↗	More apps by maniac75 ↗
Fijar colecciones arriba	Pin collections on top
Las filas de colecciones aparecen primero en el inicio, antes que las de los complementos.	Collection rows come first on the home screen, before the add-on rows.
Ajustes recomendados de la app Nuvio	Recommended Nuvio app settings
Debrid instantáneo en Nuvio	Instant Debrid in Nuvio
Con TorBox o Premiumize, Nuvio también usa tu clave para abrir los videos directamente. Se guarda en los ajustes de tu perfil de Nuvio.	With TorBox or Premiumize, Nuvio also uses your key to open videos directly. It is saved in your Nuvio profile settings.
Configura Stremio o Nuvio paso a paso, con respaldo y revisión antes de aplicar.	Set up Stremio or Nuvio step by step, with a backup and a review before applying changes.
Debridio en AIOStreams	Debridio in AIOStreams
API key de Debridio	Debridio API key
Debridio está cerrando: ya no acepta cuentas nuevas y cada cuenta deja de funcionar cuando vence su suscripción. Si todavía tienes una activa, pega aquí tu clave; si no, déjalo vacío.	Debridio is shutting down: it no longer accepts new accounts, and each account stops working when its subscription expires. If you still have an active one, paste your key here; otherwise leave it empty.
Creado por	Created by
Cuenta	Account
Respaldo	Backup
Preferencias	Preferences
Complementos	Addons
Revisar	Review
¿Dónde quieres instalar los complementos?	Where would you like to install the addons?
Elige la app que quieres configurar. Stremio y Nuvio guardan sus complementos por separado.	Choose the app to configure. Stremio and Nuvio store their addons separately.
Se detectará al conectar	Detected when you connect
Si hay varios perfiles, elige cuál vas a configurar antes de crear el respaldo.	If you have several profiles, choose the one to configure before making a backup.
Correo electrónico	Email address
Contraseña	Password
o	or
Abre	Open
Recordar cuenta en este navegador	Remember account in this browser
Guarda tu token de acceso en este navegador para reconectar automáticamente. Úsalo sólo en un equipo personal.	Stores your access token in this browser to reconnect automatically. Use it only on a personal device.
Conectar cuenta	Connect account
Olvidar cuenta guardada	Forget saved account
PASO NECESARIO PARA CONTINUAR	REQUIRED STEP TO CONTINUE
Crear respaldo seguro	Create secure backup
Continuar a preferencias →	Continue to preferences →
Copia de los ajustes de tu AIOStreams anterior (opcional)	Copy of your previous AIOStreams settings (optional)
Exportación JSON de AIOStreams	AIOStreams JSON export
No hace falta para seguir. Guárdala en privado: puede contener claves.	Not needed to continue. Keep it private: it may contain keys.
Reemplaza tus complementos actuales por los de un respaldo.	Replaces your current addons with those from a backup.
Restaurar desde JSON	Restore from JSON
Ordenar complementos y elegir catálogos	Reorder addons and choose catalogs
Las flechas mueven complementos. Desmarcar un catálogo lo quita de Inicio y Descubrir.	The arrows move addons. Unticking a catalog removes it from Home and Discover.
Guardar orden y catálogos	Save order and catalogs
← Volver a la cuenta	← Back to account
Formato de los resultados	Result format
Cómo se ve cada resultado en la lista de fuentes. Solo cambia el aspecto: los resultados y su orden son los mismos.	How each result looks in the stream list. It only changes the look: the results and their order stay the same.
Formato	Format
Tienes un orden propio de idiomas de audio y subtítulos, que no cambia con el idioma principal.	You have your own order of audio and subtitle languages, which doesn't change with the main language.
Usar el del idioma nuevo	Use the new language's order
Debridio necesita un servicio Debrid: agrega uno o deja vacía la clave de Debridio.	Debridio needs a Debrid service: add one or leave the Debridio key empty.
Poner todo al día	Bring everything up to date
Si prefieres ir por partes, usa los bloques de más abajo.	If you'd rather go step by step, use the blocks below.
Actualizando complementos…	Updating add-ons…
¿Poner todo al día? Antes de cada cambio se guarda un respaldo para poder volver atrás.	Bring everything up to date? A backup is saved before each change so you can go back.
Cómo se ve cada resultado en la lista de fuentes. Si no eliges nada, tu AIOStreams conserva el que ya tiene.	How each result looks in the stream list. If you don't pick one, your AIOStreams keeps the one it has.
Conservar el que tengo	Keep the one I have
Formato de los resultados: cambia a	Result format: changes to
Formato de los resultados: se conserva el que tienes	Result format: your current one is kept
Stremio en TV, teléfono o computador	Stremio on a TV, phone or computer
Con menos texto	With less text
Otras apps	Other apps
Light Google Drive (recomendado)	Light Google Drive (recommended)
Light Google Drive en 4 líneas	Light Google Drive in 4 lines
Google Drive minimalista	Minimalistic Google Drive
Tamtaro minimalista	Tamtaro Minimalist
Tamtaro para Apple TV	Tamtaro for Apple TV
Tamtaro para Nuvio	Tamtaro for Nuvio
Así se ven dos resultados de ejemplo (una película libre). Cada app y cada pantalla corta las líneas a su manera, así que en la tuya puede verse un poco distinto.	This is how two sample results look (a freely licensed film). Each app and screen wraps lines its own way, so yours may look slightly different.
El AIOStreams nuevo se crea en un servidor público y gratuito de AIOStreams, con la plantilla Tamtaro vigente. La dirección del anterior queda guardada en el respaldo.	The new AIOStreams is created on a free public AIOStreams server, with the current Tamtaro template. The previous address stays saved in the backup.
Idioma principal	Content language
Español Latino	Latin American Spanish
Español España	Spanish (Spain)
Preferencias adicionales de contenido	Additional content preferences
Seleccionar todos	Select all
Borrar selección	Clear selection
Perfil Kids	Kids profile
Catálogos infantiles y filtro de edad más estricto en AIOMetadata.	Kids catalogs and a stricter age filter in AIOMetadata.
Anime / Kitsu	Anime / Kitsu
Agrega Kitsu para catálogos, metadata y búsquedas de anime.	Adds Kitsu for anime catalogs, metadata, and search.
RECOMENDADO LATINO	RECOMMENDED LATAM
RECOMENDADO CASTELLANO	RECOMMENDED SPAIN
Estadísticas de Mandrake	Mandrake stats
Ver estadísticas	See stats
Cargando…	Loading…
instalaciones exitosas	successful installs
Por aplicación	By app
Instalaciones por día	Installs per day
No se pudieron cargar las estadísticas. Inténtalo en unos minutos.	Could not load the stats. Try again in a few minutes.
Quitar 4K	Remove 4K
Respaldo a restaurar	Backup to restore
Elige un respaldo…	Choose a backup…
Restaurar este respaldo	Restore this backup
Archivos locales de Stremio: se conserva salvo que lo desmarques.	Stremio local files: kept unless you untick it.
Tus listas (Trakt, Simkl, MyAnimeList)	Your lists (Trakt, Simkl, MyAnimeList)
«Tus listas» va siempre mientras tengas Trakt, Simkl o MyAnimeList conectado.	“Your lists” is always included while Trakt, Simkl or MyAnimeList is connected.
Extra opcional: Subtitle Sync	Optional extra: Subtitle Sync
Ajusta los subtítulos al archivo exacto que estás viendo. Se configura aparte, con una cuenta gratuita de OpenSubtitles.	Fits subtitles to the exact file you are watching. You set it up separately, with a free OpenSubtitles account.
Abrir subtitlesync.stream ↗	Open subtitlesync.stream ↗
el wizard no guarda esta clave, ni en sus respaldos. Guárdala antes de cerrar esta página.	the wizard doesn't keep this key, not even in its backups. Save it before closing this page.
Recordar en este navegador	Remember in this browser
Trakt en Stremio	Trakt in Stremio
Trakt en Nuvio	Trakt in Nuvio
Sincroniza lo que ves entre apps y dispositivos.	Syncs what you watch across apps and devices.
Se conecta dentro de la app: Ajustes › Integraciones › Trakt.	You connect it inside the app: Settings › Integrations › Trakt.
Volver al orden recomendado	Back to the recommended order
No ordenar catálogos y dejar la configuración que ya tengo	Don't order the catalogs; keep the setup I already have
El wizard deja los mismos catálogos, con los mismos nombres y en el mismo orden que tienes hoy, y no toca el orden del inicio guardado en Stremio. Las listas que hayas agregado a mano en el complemento de fichas no se pueden conservar.	The wizard keeps the same catalogs, with the same names and in the same order you have today, and does not touch the home order saved in Stremio. Lists you added by hand in the metadata add-on cannot be kept.
✓ Inicio de Stremio en este orden.	✓ Stremio's home screen now follows this order.
El orden que tenías antes quedó en el respaldo y vuelve junto con tus complementos si lo restauras.	The order you had before is in the backup and comes back with your add-ons if you restore it.
Cambiaste el orden de los catálogos: revisa nuevamente el plan.	You changed the order of the catalogs: review the plan again.
Listas en español	Spanish lists
Las listas en español (películas, series, documentales y «El Peliculote del día») son de	The Spanish lists (movies, series, documentaries and “El Peliculote del día”) belong to
, que las crea y mantiene: pueden cambiar. ¡Gracias!	, which creates and maintains them: they may change. Thank you!
Sin fuentes	No sources
Modo sin fuentes.	No-sources mode.
Aquí no necesitas Debrid: el wizard no instala AIOStreams y tus complementos de video quedan como están. Para instalar fuentes, vuelve atrás y elige otro punto de partida.	You don't need Debrid here: the wizard does not install AIOStreams and your video addons stay as they are. To install sources, go back and choose another starting point.
Sólo catálogos, fichas y subtítulos. No instala AIOStreams ni toca tus complementos de video: úsalo si ya tienes tus fuentes armadas.	Only catalogs, metadata and subtitles. It does not install AIOStreams or touch your video addons: use it if your sources are already set up.
Modo sin fuentes: el wizard no toca tus complementos de video. Tú decides si conservarlo.	No-sources mode: the wizard does not touch your video addons. You decide whether to keep it.
AIOStreams: no se instaló (modo sin fuentes)	AIOStreams: not installed (no-sources mode)
Modo sin fuentes: el wizard no instaló AIOStreams, así que no se probaron fuentes de video.	No-sources mode: the wizard did not install AIOStreams, so video sources were not tested.
Filas en el inicio de Nuvio: Ver ahora, Géneros, Décadas y más. Reemplaza las colecciones actuales del perfil, que quedan en el respaldo.	Home rows in Nuvio: Watch now, Genres, Decades and more. Replaces the profile's current collections, which stay in the backup.
Deja listo el perfil: orden de los complementos, fichas de AIOMetadata y datos de TMDB. Los ajustes anteriores van en el respaldo.	Gets the profile ready: addon order, AIOMetadata details and TMDB data. The previous settings go in the backup.
Con TorBox o Premiumize, Nuvio usa tu clave para abrir los videos directamente.	With TorBox or Premiumize, Nuvio uses your key to open videos directly.
Las guarda cifradas en este navegador, nunca en el servidor. Úsalo sólo en un equipo personal.	Stores them encrypted in this browser, never on the server. Use it only on a personal device.
Corrige el desfase que crece durante la película. Sin cuentas ni claves. Es nuevo: si no te convence, desactívalo.	Fixes the drift that grows during the movie. No accounts or keys. It is new: turn it off if you don't like it.
Más subtítulos de otras fuentes, con español latino aparte. Con una clave de Gemini, además traduce con IA.	More subtitles from other sources, with Latin American Spanish listed separately. With a Gemini key it also translates with AI.
Filas con recomendaciones según lo que ves, como «Porque viste…». Solo lee tu historial, nunca tu contraseña.	Rows with recommendations based on what you watch, such as “Because you watched…”. It only reads your history, never your password.
Muy útil para castellano. Se configura en español y usa tu Debrid.	Very useful for Castilian Spanish. Set up in Spanish and uses your Debrid.
Comet enfocado en contenido hispano; prioriza español.	Comet focused on Hispanic content; prioritizes Spanish.
Sólo español latino, del equipo de Cometa. Requiere TorBox, Premiumize u Offcloud.	Latin American Spanish only, from the Cometa team. Requires TorBox, Premiumize or Offcloud.
Sólo español de España, del mismo autor que Latinobrid. Requiere TorBox, Premiumize u Offcloud.	Spanish from Spain only, by the author of Latinobrid. Requires TorBox, Premiumize or Offcloud.
Elige el idioma de tu contenido: fichas y subtítulos quedan en ese idioma. En español, el audio prefiere el original y después el doblaje.	Choose your content language: metadata and subtitles will use it. In Spanish, audio prefers the original and then the dub.
Di si tienes un servicio Debrid y pega su clave. Con Debrid los videos parten al instante; sin él se usan fuentes gratuitas.	Say whether you have a Debrid service and paste its key. With Debrid, videos start instantly; without it, free sources are used.
Se instalan SubSense y OpenSubtitles PRO, sin claves. Con las claves gratuitas de SubDL y SubSource aparecen muchos más subtítulos en español latino.	SubSense and OpenSubtitles PRO are installed, no keys needed. With the free SubDL and SubSource keys you get many more Latin American Spanish subtitles.
Se instala AIOMetadata: títulos, sinopsis, pósteres y filas de inicio en tu idioma. Recomendado: tu clave y tu token gratuitos de TMDB, para que AIOStreams compruebe que cada resultado sea el título correcto.	AIOMetadata is installed: titles, plots, posters and home rows in your language. Recommended: your free TMDB key and token, so AIOStreams can check that each result is the right title.
Conecta Trakt, Simkl o MyAnimeList para ver «Continuar viendo» y tus listas en el inicio, y activa Watchly si quieres recomendaciones. Todo es opcional.	Connect Trakt, Simkl or MyAnimeList to see “Continue watching” and your lists on the home screen, and turn on Watchly if you want recommendations. Everything is optional.
Tráileres, catálogos de tu Debrid y fuentes adicionales. Todo es opcional: AIOStreams ya incluye las fuentes principales.	Trailers, your Debrid catalogs and extra sources. Everything is optional: AIOStreams already includes the main sources.
Idiomas de audio y subtítulos	Audio and subtitle languages
Catálogos de inicio	Home catalogs
Recomendaciones personalizadas	Personalized recommendations
Complementos en español	Spanish-language addons
Fuentes adicionales	Extra sources
Agregar un complemento por URL	Add an addon by URL
Tamaño máximo por archivo	Maximum file size
Sin límite	No limit
Oculta los resultados de AIOStreams (y de Cometa o TorrentsDB, si los agregas) que pesen más que esto. Útil con internet lento o un equipo modesto. Vale para películas y episodios.	Hides AIOStreams results (and those from Cometa or TorrentsDB, if you add them) larger than this. Useful with slow internet or a modest device. Applies to movies and episodes.
Oculta resultados 2160p/4K para ahorrar ancho de banda o usar equipos más modestos.	Hides 2160p/4K results to save bandwidth or use less powerful devices.
Sólo en caché	Cached only
Muestra sólo archivos ya disponibles en el Debrid; evita esperar descargas nuevas.	Shows only files already cached by your Debrid service; avoids waiting for new downloads.
Quitar WatchHub	Remove WatchHub
Elimina el complemento oficial de enlaces a servicios comerciales; no afecta tu biblioteca.	Removes the official addon linking to commercial streaming services; your library is unaffected.
Fuentes de streaming	Streaming sources
Tengo Debrid	I have Debrid
No tengo Debrid	I don't have Debrid
Modo gratuito.	Free mode.
AIOStreams usará fuentes gratuitas, sin cuenta Debrid. Algunas descargan el video desde otros usuarios (P2P): pueden tardar más en empezar y esos usuarios pueden ver tu dirección IP.	AIOStreams will use free sources, without a Debrid account. Some download the video from other users (P2P): they can take longer to start and those users can see your IP address.
Puedes usar uno o varios servicios Debrid al mismo tiempo.	You can use one or several Debrid services at once.
+ Agregar servicio	+ Add service
Continuar a complementos →	Continue to addons →
RECOMENDADO	RECOMMENDED
OPCIONAL	OPTIONAL
OPCIONAL VISUAL	VISUAL OPTION
Clave integrada de AIOMetadata	Built-in AIOMetadata key
Usar mi propia clave	Use my own key
Obtener API key ↗	Get API key ↗
¿No tienes cuenta?	No account yet?
Mira cómo crearla paso a paso.	See how to create one, step by step.
Mi API key de TVDB	My TVDB API key
Mi API key de RPDB	My RPDB API key
Modo gratuito activo.	Free mode active.
AIOStreams ya usará fuentes gratuitas. Aquí sólo aparecen los complementos que funcionan sin Debrid.	AIOStreams will already use free sources. Only addons that work without Debrid are shown here.
Trailers y resúmenes de temporada en el idioma elegido.	Trailers and season recaps in your chosen language.
Busca subtítulos en varias fuentes y los reúne en un solo complemento.	Searches several subtitle sources and combines them in one addon.
Segundo proveedor de subtítulos para ampliar cobertura y servir de respaldo.	A second subtitle provider for broader coverage and backup.
Store por Debrid	Debrid store
Catálogo para explorar lo que ya tienes guardado en cada servicio Debrid.	A catalog to explore files already saved in each Debrid service.
Estas opciones aparecen en la guía de	These options appear in the
. Se configuran automáticamente cuando es posible.	guide. They are configured automatically when possible.
RECOMENDADO ES	RECOMMENDED FOR SPANISH
SI VES ANIME	IF YOU WATCH ANIME
⚠ Inestable estos días: se ha caído varias veces. Puedes instalarlo, pero puede fallar.	⚠ Unstable these days: it has gone down several times. You can install it, but it may fail.
AnimeAV1, Henaojara, TioAnime, Latanime y más, con catálogos y streams.	AnimeAV1, Henaojara, TioAnime, Latanime, and more, with catalogs and streams.
OPCIONAL CASTELLANO	OPTIONAL SPANISH
Útil para contenido antiguo en español de España. Automatizado con TorBox o AllDebrid.	Useful for older content in Spanish from Spain. Automated with TorBox or AllDebrid.
Otra base de torrents; útil como redundancia.	Another torrent database; useful as a fallback.
Enlaces directos de sitios web, sin torrents. Funciona sin Debrid y, si usas TorBox, lo aprovecha.	Direct links from websites, no torrents. Works without Debrid and uses TorBox if you have it.
Ya tienes tu propio HdHub: se conserva tal como está.	You already have your own HdHub: it is kept as it is.
Complemento standalone seleccionado como respaldo o alternativa.	Standalone addon selected as a fallback or alternative.
Complemento de la comunidad española seleccionado.	Addon from the Spanish-speaking community selected.
Ya tienes tu propio FenixFlix: se conserva tal como está.	You already have your own FenixFlix: it is kept as it is.
PORTUGUÉS DE BRASIL	BRAZILIAN PORTUGUESE
Películas y series dobladas o subtituladas en portugués de Brasil, con enlaces directos. Funciona sin cuenta ni Debrid.	Movies and series dubbed or subtitled in Brazilian Portuguese, with direct links. Works without an account or Debrid.
Una URL	One URL
por línea	per line
Validar URLs	Validate URLs
Exportar o importar tus opciones (sin claves)	Export or import your options (no keys)
Exporta las selecciones del wizard sin contraseñas, claves Debrid ni URL privadas. Al importar tendrás que ingresar las claves y URLs personalizadas de esa cuenta.	Exports your wizard choices without passwords, Debrid keys, or private URLs. When importing, enter the keys and custom URLs for the new account.
Descargar perfil sin claves	Download profile without keys
Importar perfil	Import profile
Continuar a revisión →	Continue to review →
← Modificar opciones	← Change options
Actualizar el plan	Refresh plan
Confirmo el respaldo y el plan mostrado	I confirm the backup and the plan shown
Aplicar en Stremio	Apply to Stremio
Privacidad:	Privacy:
tu correo y contraseña sólo se usan para iniciar sesión en Stremio o Nuvio y no se guardan. Los respaldos quedan cifrados en este navegador por 30 días. «Recordar cuenta» guarda el acceso cifrado aquí: úsalo sólo en un equipo personal.	your email and password are only used to sign in to Stremio or Nuvio and are not stored. Backups stay encrypted in this browser for 30 days. “Remember account” keeps the access encrypted here: use it only on a personal device.
Proyecto independiente y no oficial, sin relación con Stremio ni Nuvio. El wizard no aloja ni enlaza contenido: sólo configura complementos de terceros en tu cuenta.	Independent, unofficial project, not affiliated with Stremio or Nuvio. The wizard does not host or link to any content: it only configures third-party add-ons in your account.
¿Te sirvió? Apoya el proyecto:	Found it useful? Support the project:
Código fuente	Source code
¿Dudas o problemas?	Questions or problems?
Únete al Discord	Join the Discord
Canal de Telegram	Telegram channel
Continuar →	Continue →
Correo de Nuvio	Nuvio email
Contraseña de Nuvio	Nuvio password
Contraseña de Stremio	Stremio password
Perfil de Nuvio	Nuvio profile
Descargar lista de Nuvio	Download Nuvio addon list
Descargar lista de Stremio	Download Stremio addon list
Cerrar ✕	Close ✕
Deja tus cuentas de Stremio y Nuvio con los mismos complementos sin configurar todo dos veces. Antes de cambiar nada, el wizard respalda la cuenta que se va a configurar, y ambas apps usan el mismo AIOStreams.	Give your Stremio and Nuvio accounts the same addons without setting everything up twice. Before changing anything, the wizard backs up the account being set up, and both apps use the same AIOStreams.
Trakt en AIOMetadata	Trakt in AIOMetadata
Agrega al inicio «Trakt Up Next» (tu siguiente episodio) y tu lista de pendientes. Abre la conexión, autoriza en Trakt, copia el Token ID que muestra AIOMetadata y pégalo aquí. No se guarda tu contraseña.	Adds “Trakt Up Next” (your next episode) and your watchlist to the home screen. Open the connection, authorize in Trakt, copy the Token ID that AIOMetadata shows and paste it here. Your password is not stored.
Conectar Trakt ↗	Connect Trakt ↗
Pegar Token ID	Paste Token ID
Agregar «Trakt Up Next»	Add “Trakt Up Next”
Agregar mi Watchlist de Trakt	Add my Trakt Watchlist
Pega el Token ID en el campo (mantén presionado o Ctrl/Cmd+V).	Paste the Token ID into the field (long-press or Ctrl/Cmd+V).
AIOMetadata no reconoce ese Token ID. Vuelve a conectar Trakt y copia el código completo.	AIOMetadata does not recognize that Token ID. Connect Trakt again and copy the full code.
Ese Token ID no es de Trakt.	That Token ID is not a Trakt token.
La autorización de Trakt venció o fue revocada. Vuelve a conectar Trakt.	The Trakt authorization expired or was revoked. Connect Trakt again.
Usar esta configuración también en Stremio	Use this setup in Stremio too
Usar esta configuración también en Nuvio	Use this setup in Nuvio too
✗ Watchly está instalado pero sin filas: no aparece en el inicio. Reconéctalo para recuperarlas.	✗ Watchly is installed but has no rows: it does not show on the home screen. Reconnect it to get them back.
¿Usas Stremio y Nuvio?	Do you use Stremio and Nuvio?
Entrar con Stremio	Sign in with Stremio
Cambiar de cuenta	Switch account
Corrige subtítulos desfasados por la velocidad del video.	Fixes subtitles that drift because of the video speed.
Clave de API corta (32 caracteres)	Short API key (32 characters)
Ese es el «Token de acceso de lectura» (el largo). Pega la «Clave de API» corta, de 32 caracteres, que aparece en la misma página de TMDB.	That's the long “API Read Access Token”. Paste the short 32-character “API Key” shown on the same TMDB page.
Simkl y MyAnimeList	Simkl and MyAnimeList
¿Llevas tu historial en Simkl o MyAnimeList? Agrega tus listas al inicio igual que con Trakt: conecta, autoriza, copia el Token ID y pégalo.	Do you track on Simkl or MyAnimeList? Add your lists to the home screen the same way as Trakt: connect, authorize, copy the Token ID and paste it.
Conectar Simkl ↗	Connect Simkl ↗
Conectar MyAnimeList ↗	Connect MyAnimeList ↗
Token ID de Simkl (opcional)	Simkl Token ID (optional)
Token ID de MyAnimeList (opcional)	MyAnimeList Token ID (optional)
Agregar «Viendo» de Simkl	Add Simkl “Watching”
Agregar «Por ver» de Simkl	Add Simkl “Plan to Watch”
Agregar «Simkl Up Next»	Add “Simkl Up Next”
Agregar «Viendo» de MyAnimeList	Add MyAnimeList “Watching”
Agregar «Por ver» de MyAnimeList	Add MyAnimeList “Plan to Watch”
Elegir y ordenar colecciones	Choose and order collections
Marca las que quieres y ordénalas con las flechas. Sin cambios, se instalan todas.	Tick the ones you want and order them with the arrows. With no changes, all are installed.
Abriendo la lista…	Loading the list…
Restablecer orden y selección	Reset order and selection
Carpetas	Folders
Solo se instala con tu propia clave de TMDB (en «Fichas y pósteres»).	Only installed with your own TMDB key (under “Titles and posters”).
Sesión iniciada en el sitio de Stremio	Signed in on Stremio's site
Elige cómo conectar tu cuenta.	Choose how to connect your account.
Inicias sesión en el sitio oficial de Stremio y vuelves aquí solo. Tu contraseña nunca pasa por el wizard.	You sign in on Stremio's official site and come back here automatically. Your password never goes through the wizard.
Otras formas:	Other ways:
con código QR	with a QR code
con correo y contraseña	with email and password
ocultar correo y contraseña	hide email and password
Escanea el QR con el celular (o abre el enlace) y aprueba el acceso en el sitio de Stremio. Cuando apruebes, vuelve a esta pantalla: el wizard lo detecta solo.	Scan the QR with your phone (or open the link) and approve access on Stremio's site. Once approved, come back to this screen: the wizard detects it automatically.
Stremio no devolvió el acceso. Prueba de nuevo o usa correo y contraseña.	Stremio didn't return access. Try again or use email and password.
✓ Stremio aprobó el acceso. Conectando…	✓ Stremio approved access. Connecting…
Abrir Stremio y aprobar ↗	Open Stremio and approve ↗
Desde otro dispositivo: escanea el QR o entra a	From another device: scan the QR or go to
Esperando que apruebes en Stremio…	Waiting for you to approve in Stremio…
El enlace venció. Pulsa el botón otra vez para crear uno nuevo.	The link expired. Press the button again to create a new one.
✓ Aprobado. Conectando…	✓ Approved. Connecting…
Creando enlace…	Creating link…
Código QR del enlace de Stremio	QR code for the Stremio link
Usar en Stremio y Nuvio	Use in Stremio and Nuvio
¿Está todo funcionando?	Is everything working?
Prueba con una película	Test with a movie
Buscando una película conocida en tu configuración… (puede tardar hasta medio minuto)	Looking up a well-known movie in your setup… (may take up to half a minute)
Watchly (recomendaciones)	Watchly (recommendations)
✓ Watchly funciona: sus recomendaciones cargan.	✓ Watchly works: its recommendations load.
✗ Watchly perdió el acceso a tu historial: sus filas salen con error 401.	✗ Watchly lost access to your history: its rows show error 401.
ⓘ Watchly responde, pero su primera fila vino vacía. Si sigue así, reconéctalo.	ⓘ Watchly answers, but its first row came back empty. If it stays that way, reconnect it.
⚠ Watchly no respondió ahora. Si sus filas fallan en la app, reconéctalo.	⚠ Watchly did not answer now. If its rows fail in the app, reconnect it.
Reconectar Watchly (con respaldo)	Reconnect Watchly (with backup)
Reconectando…	Reconnecting…
Tus claves y conexiones	Your keys and connections
Complementos repetidos	Duplicate add-ons
Están instalados más de una vez. Se conserva la primera copia de cada uno.	They are installed more than once. The first copy of each is kept.
Quitar las copias repetidas (con respaldo)	Remove the duplicate copies (with backup)
AIOMetadata: actualizar	AIOMetadata: update
Vuelve a crear AIOMetadata con lo que tienes elegido en el wizard (idioma, catálogos, Trakt, Simkl, MyAnimeList y su seguimiento) y lo cambia en el mismo lugar. No toca AIOStreams ni el resto.	Recreates AIOMetadata with what you have chosen in the wizard (language, catalogs, Trakt, Simkl, MyAnimeList and their tracking) and swaps it in the same place. It does not touch AIOStreams or anything else.
Actualizar AIOMetadata (con respaldo)	Update AIOMetadata (with backup)
¿Usas también Nuvio?	Do you also use Nuvio?
Comprueba si Nuvio tiene los mismos complementos que Stremio.	Check whether Nuvio has the same add-ons as Stremio.
Comparar con Nuvio →	Compare with Nuvio →
Comprobando…	Checking…
ⓘ No hay claves guardadas en este navegador para revisar. Si marcas «Recordar mis claves» al configurar, aquí verás si alguna dejó de servir y cuándo vence tu Debrid.	ⓘ There are no keys saved in this browser to check. If you tick “Remember my keys” when setting up, you will see here if any stopped working and when your Debrid expires.
ⓘ No hay AIOStreams entre tus complementos.	ⓘ There is no AIOStreams among your add-ons.
⚠ AIOStreams tardó demasiado en responder. Prueba de nuevo en un minuto.	⚠ AIOStreams took too long to answer. Try again in a minute.
⚠ AIOStreams no respondió a la prueba.	⚠ AIOStreams did not answer the test.
Deja Stremio y Nuvio con los mismos complementos sin configurar dos veces. La cuenta que conectaste en el paso 1 sirve de modelo y no se modifica.	Give Stremio and Nuvio the same add-ons without setting up twice. The account you connected in step 1 is the model and is not changed.
Revisa qué se copiará	Review what will be copied
Ver qué se copiará	See what will be copied
Copia la configuración	Copy the setup
Perfil de Nuvio donde copiar	Nuvio profile to copy into
Primero elige el origen.	Choose the source first.
En el paso 1 conecta la cuenta de Stremio o Nuvio cuya configuración quieres copiar. Después vuelve aquí: el wizard detectará automáticamente el sentido de la copia y te pedirá la cuenta de destino.	In step 1, connect the Stremio or Nuvio account whose setup you want to copy. Then return here: the wizard will automatically detect the direction and ask for the destination account.
Origen:	Source:
Confirmar plan para aplicar	Confirm plan to apply
Aplicación donde instalar	App to configure
AuthKey de Stremio	Stremio AuthKey
Mandrake · asistente de configuración para Stremio y Nuvio · creado por maniac75 · 2026	Mandrake · setup wizard for Stremio & Nuvio · created by maniac75 · 2026
Mandrake · asistente de configuración para Stremio y Nuvio · creado por	Mandrake · setup wizard for Stremio & Nuvio · created by
✓ Servicios OK	✓ Services OK
✓ Servicios OK · AIOStreams se creará en el servidor de respaldo	✓ Services OK · AIOStreams will be created on the backup server
Ese respaldo sólo guarda el orden del inicio, no tus complementos	That backup only holds the home screen order, not your addons
Restaurar una configuración anterior	Restore a previous setup
Colecciones de inicio en Nuvio	Nuvio home collections
AIOStreams ya consulta Torrentio, Comet, MediaFusion y otras fuentes, así que no hace falta instalarlas aparte. Estas pueden sumar resultados que AIOStreams no encuentra.	AIOStreams already searches Torrentio, Comet, MediaFusion and other sources, so there is no need to install them separately. These can add results AIOStreams does not find.
¿Tienes más perfiles en Nuvio?	Do you have more Nuvio profiles?
Copia esta misma configuración a otros perfiles de la cuenta. Antes de cambiar cada perfil, el wizard guarda su respaldo.	Copy this same setup to other profiles on the account. Before changing each profile, the wizard saves its backup.
Aplicar a los perfiles marcados	Apply to the selected profiles
Marca al menos un perfil.	Select at least one profile.
Aplicando…	Applying…
Correo o contraseña de Nuvio incorrectos. Revisa que sean los de tu cuenta Nuvio (no los de Stremio ni TorBox).	Wrong Nuvio email or password. Make sure they're your Nuvio account details (not Stremio or TorBox).
Correo o contraseña de Stremio incorrectos. Revisa que sean los de tu cuenta Stremio (no los de Nuvio ni TorBox).	Wrong Stremio email or password. Make sure they're your Stremio account details (not Nuvio or TorBox).
Tu correo de Nuvio aún no está confirmado. Revisa tu bandeja de entrada y confirma la cuenta.	Your Nuvio email isn't confirmed yet. Check your inbox and confirm the account.
Nuvio está limitando los intentos de inicio de sesión. Espera unos minutos y vuelve a intentar.	Nuvio is limiting sign-in attempts. Wait a few minutes and try again.
Stremio está limitando los intentos de inicio de sesión. Espera unos minutos y vuelve a intentar.	Stremio is limiting sign-in attempts. Wait a few minutes and try again.
Stremio no está respondiendo bien en este momento. Espera unos minutos y vuelve a intentar.	Stremio is not responding properly right now. Wait a few minutes and try again.
Nuvio no está respondiendo bien en este momento. Espera unos minutos y vuelve a intentar.	Nuvio is not responding properly right now. Wait a few minutes and try again.
No se pudo iniciar sesión en Stremio	Could not sign in to Stremio
Revisar y actualizar	Check & update
Revisando cada complemento instalado…	Checking each installed addon…
Quitar los marcados (con respaldo)	Remove the checked ones (with backup)
Quitando…	Removing…
Retirado: ya no se mantiene.	Retired: no longer maintained.
Si un complemento no responde, puede ser una caída temporal. Si es uno que instaló el wizard, al terminar el wizard se vuelve a instalar con la configuración actual.	If an addon doesn't respond, it may be a temporary outage. If the wizard installed it, finishing the wizard reinstalls it with the current setup.
Esta cuenta no tiene AIOStreams: el wizard te lo puede instalar.	This account doesn't have AIOStreams: the wizard can install it for you.
Marca al menos un complemento.	Check at least one addon.
☕ ¿Te ahorró tiempo?	☕ Did it save you time?
Extras de Nuvio (opcional)	Nuvio extras (optional)
Colecciones de inicio	Home collections
Filas Ver ahora, Géneros, Décadas, Temáticas e Internacional. Reemplaza las colecciones actuales del perfil; quedan en el respaldo.	Watch now, Genres, Decades, Themed and International rows. Replaces the profile's current collections; they stay in the backup.
Franquicias	Franchises
Fila con sagas como Star Wars o Marvel, usando tu clave de TMDB.	A row with sagas like Star Wars or Marvel, using your TMDB key.
Con tu clave gratuita de MDBList, AIOMetadata registra ahí lo que ves y tus pendientes. En Nuvio, la misma clave muestra notas de IMDb y Rotten Tomatoes (Ajustes → Integraciones → MDBList). Opcional.	With your free MDBList key, AIOMetadata logs what you watch and your watchlist there. In Nuvio the same key shows IMDb and Rotten Tomatoes ratings (Settings → Integrations → MDBList). Optional.
Clave API de MDBList (opcional)	MDBList API key (optional)
Obtener clave gratis ↗	Get a free key ↗
Prefs.	Prefs.
Complem.	Addons
Crea un respaldo antes de continuar.	Create a backup before continuing.
El wizard verificará la lista actual de complementos. Al terminar, podrás pasar a preferencias.	The wizard will verify your current addon list. When it finishes, you can move on to preferences.
Un	A
es un servicio pagado (como TorBox o Real-Debrid) que entrega el video rápido y sin cortes. Sin Debrid también funciona, con menos resultados y más esperas.	is a paid service (such as TorBox or Real-Debrid) that delivers the video fast and without stutter. It also works without Debrid, with fewer results and more waiting.
También se agregaron las colecciones de inicio de Nuvio.	Nuvio home collections were added too.
Deja Stremio o Nuvio listo en pocos minutos. Con respaldo, y nada cambia hasta que lo apruebes.	Get Stremio or Nuvio ready in a few minutes. With a backup, and nothing changes until you approve it.
¿Qué app usas?	Which app do you use?
← Inicio	← Home
Configurar mi cuenta	Set up my account
Eliges idioma y Debrid; lo demás queda con lo recomendado. Antes de instalar ves el plan.	You choose language and Debrid; everything else uses the recommended values. You see the plan before installing.
Prefiero elegir todo paso a paso	I'd rather choose everything step by step
Rápida: eliges idioma y Debrid, lo demás queda con lo recomendado. Paso a paso: eliges todo. Antes de instalar ves el plan.	Quick: you choose language and Debrid, everything else uses the recommended values. Step by step: you choose everything. You see the plan before installing.
Ya la configuré antes	I already set it up
Revisa que tus complementos respondan y ponlos al día, sin empezar de nuevo.	Check that your addons respond and bring them up to date, without starting over.
Herramientas	Tools
Copiar a otro perfil o a la otra app, pasar lo que ya viste, respaldos.	Copy to another profile or to the other app, bring your watched history, backups.
Abrir herramientas	Open tools
← Volver	← Back
Copiar	Copy
A otro perfil	To another profile
La misma configuración en otro perfil de la cuenta. Antes se respalda ese perfil.	The same setup on another profile of the account. That profile is backed up first.
A Stremio o Nuvio	To Stremio or Nuvio
Deja las dos apps con los mismos complementos sin configurar dos veces. Antes se respalda la cuenta que cambia.	Leave both apps with the same addons without setting up twice. The account that changes is backed up first.
Lo que ya viste, a otro perfil	Watched history, to another profile
Lo que ya viste, de Stremio a Nuvio	Watched history, from Stremio to Nuvio
Marca como vistas en Nuvio las películas y episodios que ya viste en Stremio. Solo agrega lo que falta.	Marks as watched in Nuvio the movies and episodes you already watched in Stremio. It only adds what is missing.
Pasar lo visto a Nuvio	Bring watched history to Nuvio
Cuidar tu cuenta	Look after your account
Respaldos	Backups
Vuelve a una configuración anterior o descarga una copia.	Go back to an earlier setup or download a copy.
Ordenar complementos y catálogos	Order addons and catalogs
Cambia el orden y elige qué catálogos se ven en Inicio y Descubrir.	Change the order and choose which catalogs show in Home and Discover.
Ordenar	Order
Deja solo los complementos oficiales, como una cuenta recién creada.	Leaves only the official addons, like a newly created account.
Restablecer	Reset
Tus opciones del asistente (sin claves)	Your wizard choices (without keys)
¿Uso Stremio y Nuvio?	I use both Stremio and Nuvio
Configura una y copia lo mismo a la otra desde «Herramientas», sin hacerlo dos veces. Ambas apps quedan con el mismo AIOStreams.	Set up one and copy the same to the other from “Tools”, without doing it twice. Both apps end up with the same AIOStreams.
Idioma	Language
Contenido y formato	Content and format
Ajustes de Nuvio	Nuvio settings
Subtítulos	Subtitles
Seguimiento	Tracking
Idioma y Debrid	Language and Debrid
Revisar y aplicar	Review and apply
Listo	Done
Revisa y aplica los cambios	Review and apply the changes
Copiar los dos datos	Copy both values
Queda cifrado aquí, para actualizar AIOStreams después con «Revisar y actualizar».	It stays encrypted here, to update AIOStreams later with “Check & update”.
Ya no está guardado en este navegador.	It is no longer saved in this browser.
¿Y ahora?	What now?
Copiar esto a otro perfil o a Nuvio	Copy this to another profile or to Nuvio
Copiar esto a otro perfil o a Stremio	Copy this to another profile or to Stremio
Cómo leer los resultados	How to read the results
Subtitle Sync: ajusta los subtítulos al archivo exacto ↗	Subtitle Sync: match subtitles to the exact file ↗
Entra a la cuenta de Nuvio y elige el perfil. Los complementos de ese perfil no se tocan.	Sign in to the Nuvio account and choose the profile. That profile's addons are not touched.
Entraste a Nuvio. Elige el perfil y pulsa «Ver qué se pasará».	You are signed in to Nuvio. Choose the profile and press “See what will be brought over”.
Lo que ya viste en Stremio	What you already watched in Stremio
`;
  var exact = new Map(entries.trim().split('\n').map(function(line){
    var cut=line.indexOf('\t');return [line.slice(0,cut),line.slice(cut+1)];
  }));
  var dynamic = `
Acceso directo ✓	Direct access ✓
Wizard sin conexión	Wizard offline
AIOStreams destino offline	Target AIO offline
Progreso del asistente	Wizard progress
AIOStreams: servidor de respaldo	AIOStreams: backup server
Nuvio no lo usa: la app ya trae esa función.	Nuvio doesn't use it: the app already has that feature.
Este paso no cambia tus complementos.	This step does not change your addons.
Ingresa tu correo y contraseña de Stremio.	Enter your Stremio email and password.
No se pudo recuperar la cuenta guardada. Conéctala de nuevo.	Could not restore the saved account. Connect again.
Guardaremos tus complementos y sus URL antes de instalar un AIOStreams nuevo. El AIOStreams anterior no se modificará.	We will save your addons and URLs before installing a new AIOStreams. The previous AIO will not be changed.
Guardaremos tus complementos y sus URL antes de instalar un AIOStreams nuevo. El AIOStreams anterior no se modificará; puedes añadir una copia de sus ajustes si ya tienes la exportación.	We will save your addons and URLs before installing a new AIOStreams. The previous AIO will not be changed; you may attach its settings if you already have an export.
Guardaremos tus complementos y después instalaremos AIOStreams. No necesitas una exportación JSON.	We will save your addons and then install AIOStreams. You do not need a JSON export.
Comprobando clave…	Checking key…
ⓘ No se pudo comprobar la clave ahora. Puedes continuar y revisar después.	ⓘ Could not check this key right now. You can continue and review it later.
Procesando…	Processing…
Conectando…	Connecting…
No se pudo guardar la cuenta en este navegador.	Could not save this account in this browser.
Si la sesión guardada venció, vuelve a conectar la cuenta.	If your saved session expired, connect again.
Creando y verificando…	Creating and verifying…
Rehacer respaldo	Create backup again
RESPALDO VERIFICADO ✓	BACKUP VERIFIED ✓
Ya puedes pulsar «Continuar a preferencias» aquí mismo.	You can now click “Continue to preferences” here.
Tus complementos y sus URL quedaron guardados y verificados. El AIOStreams anterior no se modificó.	Your addons and URLs were saved and verified. The previous AIO was not changed.
✓ COPIA CREADA Y VERIFICADA	✓ BACKUP CREATED AND VERIFIED
RESPALDO PENDIENTE	BACKUP PENDING
Se instalará un AIOStreams nuevo y el anterior permanecerá intacto.	A new AIO will be installed; the previous one stays unchanged.
Se instalará un AIOStreams nuevo; el anterior no se modificará.	A new AIO will be installed; the previous one will not be changed.
Puedes continuar con tus preferencias.	You can continue to preferences.
Copia verificada ✓. Ya puedes configurar.	Backup verified ✓. You can continue.
No se habilitó la configuración: 	Setup was not enabled: 
Instalación nueva	New installation
No se pudo crear el respaldo. Revisa el mensaje de error y vuelve a pulsar «Crear respaldo seguro».	Could not create the backup. Check the error and click “Create secure backup” again.
No hay URLs para validar.	There are no URLs to validate.
Validando…	Validating…
No se pudo copiar	Could not copy
URL copiada ✓	URL copied ✓
Copiar URL	Copy URL
Subir	Move up
Bajar	Move down
Catálogos	Catalogs
Quitar	Remove
Servicio	Service
Esperando para comprobar…	Waiting to check…
Cambiaste opciones: revisa nuevamente el plan.	Options changed: review the plan again.
Ingresa tu correo y contraseña de Nuvio.	Enter your Nuvio email and password.
La instancia no ofrece todas las claves compartidas ahora. Para los servicios no disponibles, usa una clave propia.	The instance does not offer all shared keys right now. Use your own key for unavailable services.
Agrega al menos un Debrid con su API key o elige «No tengo Debrid».	Add at least one Debrid service and its API key, or choose “I don't have Debrid”.
Modo gratuito: AIOStreams usará fuentes HTTP/P2P compatibles y no configurará ningún servicio Debrid.	Free mode: AIOStreams will use compatible HTTP/P2P sources and will not configure any Debrid service.
Modo gratuito activo: se usarán fuentes HTTP/P2P compatibles.	Free mode active: compatible HTTP/P2P sources will be used.
Ingresa la API key de tu servicio Debrid o elige «No tengo Debrid».	Enter your Debrid service API key or choose “I don't have Debrid”.
Cambiaste el modo de streaming: revisa nuevamente el plan.	Streaming mode changed: review the plan again.
Perfil importado en modo gratuito. Revisa tus opciones y URLs personales antes de continuar.	Profile imported in free mode. Review your options and personal URLs before continuing.
Revisando…	Reviewing…
Corrige las claves marcadas antes de revisar el plan.	Correct the marked keys before reviewing the plan.
REEMPLAZAR	REPLACE
ELIMINAR	REMOVE
AGREGAR	ADD
ID REPETIDO	DUPLICATE ID
ID REPETIDO · ELIGE UNO	DUPLICATE ID · CHOOSE ONE
AGREGAR AL PERFIL	ADD TO PROFILE
Plan revisado. Puedes configurar cuando estés conforme.	Plan reviewed. You can apply it when ready.
Respaldo no válido. Crea uno nuevo antes de configurar.	Invalid backup. Create a new one before applying changes.
Primero revisa el plan final.	Review the final plan first.
Configurando…	Configuring…
Aplicando cambios. No cierres esta pestaña.	Applying changes. Do not close this tab.
Descargar lista y URL de complementos	Download addon list and URLs
Ver complementos instalados	View installed addons
Configuración aplicada. Tu respaldo anterior sigue disponible para restaurar.	Configuration applied. Your previous backup is still available for restoration.
Cuenta olvidada en este navegador. Puedes conectarte con otra cuenta.	Saved account removed from this browser. You can connect a different account.
Guardando…	Saving…
Orden y catálogos verificados. Crea un respaldo nuevo para seguir.	Order and catalogs verified. Create a new backup to continue.
Perfil importado. Revisa nuevamente el plan.	Profile imported. Review the plan again.
Perfil importado. Ingresa tus claves Debrid y URLs personales antes de revisar.	Profile imported. Enter your Debrid keys and personal URLs before reviewing.
El archivo de perfil es demasiado grande.	The profile file is too large.
Formato de perfil no reconocido.	Unrecognized profile format.
Completa o elimina las filas Debrid sin API key.	Complete or remove Debrid rows without an API key.
Hay servicios Debrid repetidos. Conserva una sola fila por servicio.	Duplicate Debrid services. Keep just one row per service.
Comprobando las claves Debrid…	Checking Debrid keys…
Corrige la clave indicada antes de continuar.	Correct the indicated key before continuing.
No hay AIOStreams instalado	No AIO installed
no hay AIOStreams instalado	no AIO installed
configuración interna respaldada	internal settings backed up
sin configuración interna respaldada	internal settings not backed up
queda intacto; su URL está respaldada, pero sus ajustes internos no están disponibles	left untouched; its URL is backed up, but its internal settings are unavailable
URL respaldada; ajustes internos no disponibles	URL backed up; internal settings unavailable
no confirmada	not confirmed
sin respuesta	no response
Puedes guardar nombres y URL para reinstalarlos manualmente. Las URL pueden incluir claves privadas.	You can save names and URLs to reinstall addons manually. URLs may contain private keys.
Descargar lista de complementos y URL	Download addon list and URLs
ID de complemento repetido	Duplicate addon ID
. Revisa las variantes antes de conservarlas.	. Review the variants before keeping them.
No disponible	Unavailable
Descargar copia JSON	Download JSON backup
Guárdala en privado: puede contener URLs configuradas con tokens.	Keep it private: it may contain configured URLs with tokens.
Tu lista de complementos está respaldada. Para actualizar el AIOStreams existente, adjunta su exportación JSON y crea otra copia.	Your addon list is backed up. To update the existing AIO, attach its JSON export and make another backup.
ajustes respaldados	settings backed up
exportación adjunta	export attached
lectura de la instancia	read from instance
ajustes internos pendientes de respaldo	internal settings still need a backup
El AIOStreams actual requiere la contraseña original o su exportación JSON para actualizarlo.	The current AIO requires its original password or JSON export for an update.
La exportación AIOStreams supera 900 KB.	The AIO export is over 900 KB.
La exportación AIOStreams no es un JSON válido.	The AIO export is not valid JSON.
El archivo no tiene el formato de respaldo de Stremio/Bootstrapper.	This file is not a Stremio/Bootstrapper backup.
¿Restaurar exactamente el respaldo anterior?	Restore the exact previous backup?
Restaurando…	Restoring…
Crea un nuevo respaldo para continuar.	Create a new backup to continue.
La configuración interna de AIOStreams está en la exportación descargable y debe importarse en AIOStreams.	The internal AIO settings are in the downloadable export and must be imported into AIOStreams.
El respaldo no contiene configuración interna de AIOStreams.	The backup does not contain internal AIO settings.
Descargar configuración AIOStreams anterior	Download previous AIO configuration
→ Se instalará otro AIOStreams en el servidor recomendado y la URL anterior quedará en el respaldo.	→ Another AIOStreams will be installed on the recommended server; the old URL stays in the backup.
→ No se puede actualizar esta instancia desde el wizard. Elige cambiar.	→ This instance cannot be updated from the wizard. Choose a different instance.
→ Se instalará en la instancia recomendada; la URL anterior quedará en el respaldo.	→ The recommended instance will be used; the old URL stays in the backup.
 (AIOStreams nuevo; el anterior no se modifica y su URL queda respaldada).	 (new AIO; the previous one is unchanged and its URL is backed up).
 (se actualiza la instalación existente).	 (the existing installation is updated).
 (nueva instalación).	 (new installation).
AIOStreams nuevo: se aplicará el perfil seleccionado desde cero.	New AIO: the selected setup will be applied from scratch.
Comparación detallada AIOStreams no disponible: adjunta su exportación en el respaldo.	Detailed AIO comparison is unavailable: attach its export to the backup.
AIOStreams ya tiene este perfil; no hubo cambios.	AIO already has this setup; no changes were made.
Cambió el manifiesto: actualiza o reinstala sólo AIOStreams en Stremio para que reconozca los nuevos catálogos o recursos.	The manifest changed: update or reinstall only AIO in Stremio so it recognizes the new catalogs or resources.
No cambió el manifiesto: no necesitas reinstalar.	The manifest did not change: no reinstall is needed.
Push completado. Revisa nuevamente antes de enviar otros cambios.	Push complete. Review the plan again before sending other changes.
correcta	correct
en línea	online
Tu AIOStreams quedó en el servidor de respaldo	Your AIOStreams is on the backup server
El servidor principal no respondía. El de respaldo usa el mismo programa y la misma configuración: no tienes que hacer nada.	The main server wasn't responding. The backup one runs the same software with the same setup, so there's nothing you need to do.
Los servidores de AIOStreams no responden en este momento. Espera unos minutos y vuelve a intentar.	The AIOStreams servers aren't responding right now. Wait a few minutes and try again.
Guarda esta clave para editar AIOStreams	Save this key to edit AIOStreams
Estas son las credenciales de administración del AIOStreams que acaba de crear el wizard. Las necesitarás para volver a entrar y cambiar su configuración más adelante.	These are the administrator credentials for the AIOStreams instance the wizard just created. You will need them to sign in again and change its settings later.
UUID de AIOStreams	AIOStreams UUID
Clave de edición / contraseña	Editing key / password
Copiar UUID	Copy UUID
Copiar clave	Copy key
Copiar ambos	Copy both
Guardar en el navegador	Save in browser
Guardado en el navegador ✓	Saved in browser ✓
Descargar para gestor de contraseñas	Download for password manager
Queda guardado para este sitio. Búscalo como «AIOStreams» en el gestor de contraseñas del navegador.	Saved for this site. Look for "AIOStreams" in your browser's password manager.
El navegador no permitió guardarlo. Usa «Descargar para gestor de contraseñas» o cópialo a mano.	The browser did not allow saving it. Use "Download for password manager" or copy it manually.
Importante:	Important:
el wizard no guarda esta contraseña en el servidor ni en sus respaldos. Se mantiene sólo durante esta sesión y en el JSON que descargues.	the wizard does not store this password on the server or in its backups. It is only kept during this session and in the JSON file you download.
Antes de cerrar o recargar esta página, guárdala en un gestor de contraseñas o en otro lugar seguro.	Before closing or reloading this page, save it in a password manager or another secure location.
Descargar JSON con credenciales AIOStreams	Download AIO credentials JSON
El JSON contiene otra copia del UUID, la clave de edición y la URL de instalación de AIOStreams. Guárdalo también en privado.	The JSON contains another copy of the UUID, editing key, and AIOStreams installation URL. Keep it private as well.
no guarda esta clave de AIOStreams	does not store this AIOStreams key
UUID copiado ✓	UUID copied ✓
Clave copiada ✓	Key copied ✓
Credenciales copiadas ✓	Credentials copied ✓
El orden cambió. Crea un nuevo respaldo antes de configurar.	The order changed. Create a new backup before applying the setup.
Se instalará otro AIOStreams en el servidor recomendado; el anterior no se modificará y su URL está en el respaldo.	Another AIOStreams will be installed on the recommended server; the previous one will not be changed, and its URL is in the backup.
Se actualiza el AIOStreams en su instancia actual.	AIO is updated on its current instance.
Se cambiará a Midnight nightly si está en otra instancia.	It will switch to Midnight nightly if it is on another instance.
Se configurará AIOMetadata; si su clave TMDB compartida falla, se conservará la instalación actual.	AIOMetadata will be configured; if its shared TMDB key fails, the current installation will be kept.
Se conserva Cinemeta en la versión base del wizard.	Cinemeta is kept in the wizard's base setup.
Se reinstala con el idioma elegido.	Reinstalled with your chosen language.
Streailer está desactivado en el formulario.	Streailer is turned off in the form.
ElfHosted lo apaga el 1 de enero de 2027 y deja de dar resultados.	ElfHosted switches it off on 1 January 2027 and it stops returning results.
SubSense está desactivado en el formulario.	SubSense is turned off in the form.
Se reinstala con la configuración elegida.	Reinstalled with your chosen setup.
OpenSubtitles PRO está desactivado.	OpenSubtitles PRO is turned off.
Anime Kitsu seguirá instalado.	Anime Kitsu will remain installed.
Anime está desactivado.	Anime is turned off.
Se recrea según los Debrid seleccionados.	Recreated for the selected Debrid services.
Stores están desactivados.	Stores are turned off.
WatchHub está marcado para eliminar.	WatchHub is marked for removal.
Complemento ajeno al wizard: tú decides si conservarlo.	Addon outside the wizard: you decide whether to keep it.
Cambios automáticos	Automatic changes
El AIOStreams anterior no se modificó.	The previous AIO was not changed.
El AIOStreams anterior no se modificará.	The previous AIO will not be changed.
El servidor no confirmó la verificación	The server did not confirm verification
No se pudo actualizar AIOStreams	Could not update AIO
Ingresa una clave válida.	Enter a valid key.
No hay una comprobación automática fiable para este servicio. Revisa que la clave esté completa.	No reliable automatic check is available for this service. Make sure the key is complete.
Escribe también la contraseña para comprobar la cuenta de Easynews.	Also enter the password to check the Easynews account.
Contraseña no válida.	Invalid password.
Easynews rechazó el usuario o la contraseña.	Easynews rejected the username or password.
Cuenta de Easynews verificada.	Easynews account verified.
El servicio no pudo responder ahora. Prueba de nuevo más tarde.	The service could not respond right now. Try again later.
TVDB no aceptó esta API key.	TVDB did not accept this API key.
TorBox no aceptó esta API key.	TorBox did not accept this API key.
No se pudo comprobar ahora. Comprueba la clave en el sitio del servicio.	Could not verify this key right now. Check it on the service website.
`;
  dynamic.trim().split('\n').forEach(function(line){var cut=line.indexOf('\t');exact.set(line.slice(0,cut),line.slice(cut+1));});
  var reverse=new Map(Array.from(exact,function(pair){return [pair[1],pair[0]];}));
  window.wizardOriginal=function(input){
    var match=String(input).match(/^(\s*)([\s\S]*?)(\s*)$/);
    return match[1]+(reverse.get(match[2])||match[2])+match[3];
  };
  var checkPatterns = [
    [/^Verificado: (.*?) ya tiene los (\d+) complementos esperados y usa el mismo AIOStreams\.$/,'Verified: $1 already has all $2 expected addons and uses the same AIOStreams.'],
    [/^Aún no coincide: (.*?) tiene (\d+) complementos; se esperan (\d+)\. Puedes respaldar y revisar antes de aplicar\.$/,'Not yet a match: $1 has $2 addons; $3 are expected. You can back up and review before applying.'],
    [/^No se pudo comprobar: ([\s\S]+)$/,function(m,a){return 'Could not check: '+translate(a);}],
  ];
  var patterns = [
    [/^(\d+) son propios de Stremio y no se revisan\.$/,'$1 belong to Stremio itself and are not checked.'],
    [/^Se reemplaza lo que ese perfil ya tenía de: (.*)\.$/,'Replaces what that profile already had of: $1.'],
    [/^Colecciones de inicio de Nuvio: (\d+) agregadas$/,'Nuvio home collections: $1 added'],
    [/^(\d+) países$/,'$1 countries'],
    [/^✓ ([\d.]+) instalaciones exitosas$/,function(m,a){return '✓ '+a.replace(/\./g,',')+' successful installs';}],
    [/^Ajustes de la app Nuvio: listos( \(con Debrid instantáneo\))?$/,function(m,a){return 'Nuvio app settings: ready'+(a?' (with Instant Debrid)':'');}],
    [/^Ajustes de la app Nuvio: no se pudieron aplicar \(([\s\S]*)\)$/,'Nuvio app settings: could not be applied ($1)'],
    [/^AIOStreams: Tamtaro (\S+) · formato (.*)$/,'AIOStreams: Tamtaro $1 · $2 format'],
    [/^(AIOStreams|AIOMetadata): (en línea|sin respuesta)$/,function(m,a,b){return a+': '+translate(b);}],
    [/^Omitidos porque no respondieron: (.*)$/,'Skipped because they did not respond: $1'],
    [/^Huella: (.*)$/,'Fingerprint: $1'],
    [/^El respaldo de (Stremio|Nuvio) permite restaurar la colección anterior, pero$/,'The $1 backup can restore the previous add-on list, but it'],
    [/^(Diferencias con el AIOStreams anterior|Campos AIOStreams que cambiarán) \((\d+) mostrados\): (.*)$/,function(m,a,b,c){return translate(a)+' ('+b+' shown): '+c;}],
    [/^AIOStreams detectado en otra instancia \((.*)\)$/,function(m,a){return 'AIOStreams found on another instance ('+translate(a)+')';}],
    [/^No se pudo guardar la colección en (Stremio|Nuvio): ([\s\S]*)$/,function(m,a,b){return 'Could not save the add-on list in '+a+': '+translate(b);}],
    [/^No se pudo verificar la colección en (Stremio|Nuvio): ([\s\S]*)$/,function(m,a,b){return 'Could not verify the add-on list in '+a+': '+translate(b);}],
    [/^No se pudo guardar la colección en (.*)$/,'Could not save the addon collection in $1'],
    [/^(Stremio|Nuvio) no se modifica\. Antes de cambiar (Stremio|Nuvio), el wizard la respalda\. Cinemeta y Streailer no se copian porque Nuvio no los usa; AIOStreams y el resto quedan iguales\.$/,'$1 is not changed. Before changing $2, the wizard backs it up. Cinemeta and Streailer are not copied because Nuvio doesn\'t use them; AIOStreams and the rest stay the same.'],
    [/^(Stremio|Nuvio) no se modifica\. Antes de cambiar (Stremio|Nuvio), el wizard la respalda\. Se conservan Cinemeta y Streailer si ya estaban en Stremio\.$/,'$1 is not changed. Before changing $2, the wizard backs it up. Cinemeta and Streailer are kept if Stremio already had them.'],
    [/^Cuenta: (.*) · perfil «(.+)»$/,'Account: $1 · profile “$2”'],
    [/^Sesión iniciada en el sitio de Stremio · perfil «(.+)»$/,'Signed in on the Stremio site · profile “$1”'],
    [/^Perfil «(.+)»$/,'Profile “$1”'],
    [/^complementos: (\d+) configurados por el wizard y (\d+) conservados\. La colección quedó verificada en tu cuenta\.$/,'add-ons: $1 configured by the wizard and $2 kept. Your account was verified.'],
    [/^(.+) \(sin permiso de complementos en la app\)$/,'$1 (no add-on permission in the app)'],
    [/^([\s\S]*?) En Stremio, «(.+)» no tiene permiso para administrar complementos: si el problema sigue, actívalo en los perfiles de Stremio \(desde la cuenta principal\) y vuelve a intentarlo\.$/,function(m,a,n){return translate(a)+' In Stremio, “'+n+'” is not allowed to manage add-ons: if the problem persists, allow it in Stremio’s profile settings (from the main account) and try again.';}],
    [/^Stremio no dio acceso a ese perfil: (.*)$/,'Stremio did not give access to that profile: $1'],
    [/^PIN de «(.+)»$/,'PIN for “$1”'],
    [/^Copiando a «(.+)»…$/,'Copying to “$1”…'],
    [/^Copiar a «(.+)»$/,'Copy to “$1”'],
    [/^✓ «(.+)»: (\d+) complementos(, con su propio Watchly)?(, inicio de Stremio en este orden)?(, no se pudo ordenar el inicio de Stremio \(.*\))?\.$/,function(m,a,b,c,d,e){return '✓ “'+a+'”: '+b+' add-ons'+(c?', with its own Watchly':'')+(d?', Stremio home in this order':'')+(e?', the Stremio home could not be ordered':'')+'.';}],
    [/^✗ «(.+)»: no se pudo copiar \((.*)\)\. Ese perfil quedó como estaba\.$/,'✗ “$1”: could not copy ($2). That profile was left as it was.'],
    [/^Respaldo de «(.+)»: (.+)\.$/,function(m,a,b){return 'Backup of “'+a+'”: '+(b==='guardado en este navegador'?'saved in this browser':b)+'.';}],
    [/^Se copiarán (\d+) complemento\(s\)( \(todos\))?\. «(.+)» quedará con (\d+) en total(, incluidos (\d+) que ya tenía)?\.$/,function(m,a,t,n,c,x,k){return a+' add-on(s) will be copied'+(t?' (all)':'')+'. “'+n+'” will end up with '+c+' in total'+(x?', including '+k+' it already had':'')+'.';}],
    [/^✓ Listo\. «(.+)» quedó con (\d+) complementos( y su propio Watchly)?\. Cierra y vuelve a abrir Stremio en ese perfil\.$/,function(m,a,b,c){return '✓ Done. “'+a+'” now has '+b+' add-ons'+(c?' and its own Watchly':'')+'. Close and reopen Stremio in that profile.';}],
    [/^No se pudo usar el perfil «(.+)»: ([\s\S]+) Se volvió al perfil principal\.$/,function(m,a,b){return 'Could not use profile “'+a+'”: '+translate(b)+' Switched back to the main profile.';}],
    [/^Origen: perfil «(.+)», que no se modifica\. ([\s\S]+)$/,function(m,a){return 'Source: profile “'+a+'”, which is not changed. The target profile is backed up before it changes and keeps what it already has. All profiles use the same Trakt, Simkl and MyAnimeList connections; Watchly is created separately for each profile.';}],
    [/^No se pudo leer tus complementos: ([\s\S]+)$/,function(m,a){return 'Could not read your add-ons: '+translate(a);}],
    [/^No se pudo preparar la copia: ([\s\S]+)$/,function(m,a){return 'Could not prepare the copy: '+translate(a);}],
    [/^No se pudo copiar: ([\s\S]+)$/,function(m,a){return 'Could not copy: '+translate(a);}],
    [/^1 · Conecta tu cuenta (.*)$/,'1 · Connect your $1 account'],
    [/^Complementos actuales: (.*)$/,'Current addons: $1'],
    [/^Clave verificada con (.*?)\.$/,'Key verified with $1.'],
    [/^Ahora: conservas (\d+) de (\d+)\.$/,'Now: keeping $1 of $2.'],
    [/^Hay versiones nuevas de (\d+) complemento\(s\)$/,'New versions for $1 add-on(s)'],
    [/^TMDB: (se agregan|se conservan) tus claves \((clave y token|clave|token)\)$/,function(m,a,b){return 'TMDB: your '+({'clave y token':'key and token',clave:'key',token:'token'})[b]+(a==='se agregan'?' will be added':' are kept');}],
    [/^✓ (\d+) complementos actualizados$/,'✓ $1 add-ons updated'],
    [/^✓ Se agregaron: (.+)\.$/,'✓ Added: $1.'],
    [/^⚠ No responden en este momento y no se instalarán ahora: (.+)\. Puedes aplicar igual y volver más tarde por ellos\.$/,'⚠ Not answering right now and will not be installed now: $1. You can apply anyway and come back for them later.'],
    [/^✗ Siguen sin responder: (.+)\. Prueba de nuevo en unos minutos\.$/,'✗ Still not answering: $1. Try again in a few minutes.'],
    [/^No se pudo reintentar: ([\s\S]+)$/,function(m,a){return 'Could not retry: '+translate(a);}],
    [/^✓ AIOStreams encontró (\d+) fuentes para «(.+)» en (\d+) s\.$/,'✓ AIOStreams found $1 sources for “$2” in $3 s.'],
    [/^✗ AIOStreams respondió sin fuentes para «(.+)»\. Revisa tu clave Debrid \(abajo\) o que tu suscripción siga activa\.$/,'✗ AIOStreams answered with no sources for “$1”. Check your Debrid key (below) or that your subscription is still active.'],
    [/^(\d+) copias$/,'$1 copies'],
    [/^Comprobando (\d+) claves…$/,'Checking $1 keys…'],
    [/^✓ (.+) funciona\.$/,'✓ $1 works.'],
    [/^✓ (.+) funciona · vence el (.+) \((-?\d+) días\)\.$/,'✓ $1 works · expires $2 ($3 days).'],
    [/^⚠ (.+) funciona, pero la suscripción vence el (.+) \(en (-?\d+) días\)\.$/,'⚠ $1 works, but the subscription expires $2 (in $3 days).'],
    [/^✗ (.+): la suscripción venció el (.+)\.$/,'✗ $1: the subscription expired on $2.'],
    [/^✗ (.+): dejó de funcionar\. Cámbiala en «Paso a paso» y vuelve a aplicar\.$/,'✗ $1: stopped working. Change it in “Step by step” and apply again.'],
    [/^⚠ (.+): no se pudo comprobar ahora\.$/,'⚠ $1: could not be checked right now.'],
    [/^Se aplicará: (.+)\. Para cambiarlo, ajústalo en «Paso a paso» → Seguimiento y vuelve aquí\.$/,function(m,a){return 'Will apply: '+a.replace(/sin /g,'no ').replace(/ conectado/g,' connected').replace(/, con seguimiento/g,', with tracking')+'. To change it, adjust it in “Step by step” → Tracking and come back here.';}],
    [/^✓ Watchly reconectado: sus recomendaciones ya cargan\. Cierra y vuelve a abrir (Stremio|Nuvio)\.$/,'✓ Watchly reconnected: its recommendations load now. Close and reopen $1.'],
    [/^✓ Watchly reconectado\. Sus filas pueden tardar unos minutos en llenarse; cierra y vuelve a abrir (Stremio|Nuvio)\.$/,'✓ Watchly reconnected. Its rows may take a few minutes to fill; close and reopen $1.'],
    [/^✓ Se quitó 1 copia repetida\. Tu cuenta queda con (\d+) complementos\. Respaldo: (.+)\.$/,function(m,b,c){return '✓ Removed 1 duplicate copy. Your account now has '+b+' add-ons. Backup: '+(c==='guardado en este navegador'?'saved in this browser':c)+'.';}],
    [/^✓ Se quitaron (\d+) copias repetidas\. Tu cuenta queda con (\d+) complementos\. Respaldo: (.+)\.$/,function(m,a,b,c){return '✓ Removed '+a+' duplicate copies. Your account now has '+b+' add-ons. Backup: '+(c==='guardado en este navegador'?'saved in this browser':c)+'.';}],
    [/^✓ AIOMetadata actualizado(; el seguimiento en (.+) quedó activo)?\. Cierra y vuelve a abrir (Stremio|Nuvio)\. Respaldo: (.+)\.$/,function(m,x,a,p,c){return '✓ AIOMetadata updated'+(x?'; tracking in '+a.replace(' y ',' and ')+' is on':'')+'. Close and reopen '+p+'. Backup: '+(c==='guardado en este navegador'?'saved in this browser':c)+'.';}],
    [/^✗ No se pudo actualizar AIOMetadata: ([\s\S]+)$/,function(m,a){return '✗ Could not update AIOMetadata: '+translate(a);}],
    [/^No se pudo hacer la prueba ahora: ([\s\S]+)$/,function(m,a){return 'The test could not run right now: '+translate(a);}],
    [/^⚠ No responde: (.+)\. Puede que la instalación falle; inténtalo en unos minutos\.$/,function(m,a){return '⚠ Not responding: '+a.replace('inicio de sesión','sign-in').replace('servidor del wizard','wizard server').replace('AIOStreams (servidor donde se crea)','AIOStreams (server where it is created)').replace('plantilla Tamtaro','Tamtaro template')+'. Setup may fail; try again in a few minutes.';}],
    [/^No se pudo reconectar Watchly: ([\s\S]+)$/,function(m,a){return 'Could not reconnect Watchly: '+translate(a);}],
    [/^No se pudieron quitar: ([\s\S]+)$/,function(m,a){return 'Could not remove them: '+translate(a);}],
    [/^ⓘ (\d+) de sus fuentes internas no respondieron esta vez; es normal que alguna falle\.$/,'ⓘ $1 of its internal sources did not answer this time; it is normal for one to fail.'],
    [/^ⓘ (\d+) de sus fuentes internas devolvieron error\.$/,'ⓘ $1 of its internal sources returned an error.'],
    [/^⚠ Tu AIOStreams \(el wizard no lo cambió\) respondió sin fuentes para «(.+)»\.$/,'⚠ Your AIOStreams (the wizard did not change it) answered with no sources for “$1”.'],
    [/^⚠ AIOStreams respondió, pero sin fuentes para «(.+)»\. En modo gratuito puede pasar: prueba con otra película en (.+)\.$/,'⚠ AIOStreams answered, but with no sources for “$1”. That can happen in free mode: try another movie in $2.'],
    [/^⚠ AIOStreams respondió, pero sin fuentes para «(.+)»\. Lo más probable es una clave Debrid mal copiada o una cuenta Debrid vencida: revísala y vuelve a aplicar\.$/,'⚠ AIOStreams answered, but with no sources for “$1”. The most likely cause is a mistyped Debrid key or an expired Debrid account: check it and apply again.'],
    [/^ⓘ Subtítulos: (.+) no respondió a la prueba\.$/,'ⓘ Subtitles: $1 did not answer the test.'],
    [/^✓ Subtítulos: (.+?) encontró (\d+)( \(.*\))?\.$/,function(m,a,b,c){return '✓ Subtitles: '+a+' found '+b+(c||'')+'.';}],
    [/^ⓘ Subtítulos: (.+) respondió sin resultados para esta película\.$/,'ⓘ Subtitles: $1 answered with no results for this movie.'],
    [/^No se pudo hacer la prueba ahora\. Tu configuración ya quedó aplicada; puedes probarla abriendo (.+)\.$/,'The test could not run right now. Your setup is already applied; you can try it by opening $1.'],
    [/^Respaldo: (.+)\. Cierra y vuelve a abrir Stremio para verlos\.$/,'Backup: $1. Close and reopen Stremio to see them.'],
    [/^No se pudo actualizar: ([\s\S]+)$/,function(m,a){return 'Could not update: '+translate(a);}],
    [/^No se pudo actualizar AIOStreams y no se pudo confirmar que volviera a como estaba; su configuración anterior está en tu respaldo\. ([\s\S]*)$/,function(m,a){return 'Could not update AIOStreams, and could not confirm that it went back to how it was; its previous settings are in your backup. '+translate(a);}],
    [/^Colección (Stremio|Nuvio) restaurada \((\d+) complementos\)\.$/,'$1 add-on list restored ($2 add-ons).'],
    [/^([^:]+): (\d+) complementos( y colecciones)?(, con los ajustes de la app)?\.$/,function(m,a,b,c,d){return a+': '+b+' add-ons'+(c?' and collections':'')+(d?', with the app settings':'')+'.';}],
    [/^[Nn]o se pudo ordenar el inicio de Stremio \(([\s\S]*)\)\.?$/,function(m,a){return 'The Stremio home could not be ordered ('+translate(a)+').';}],
    [/^Se conservó el que ya tenías de: (.*)\.$/,'The one you already had was kept: $1.'],
    [/^No respondieron, así que no se pudo comprobar su versión: ([^✓✗⚠]*)\.$/,'Did not respond, so their version could not be checked: $1.'],
    [/^No se pudo restaurar: ((?:las colecciones de inicio de Nuvio|los ajustes de la app Nuvio|el orden del inicio)(?:, (?:las colecciones de inicio de Nuvio|los ajustes de la app Nuvio|el orden del inicio))*)\.$/,function(m,a){return 'Could not be restored: '+a.replace('las colecciones de inicio de Nuvio','the Nuvio home collections').replace('los ajustes de la app Nuvio','the Nuvio app settings').replace('el orden del inicio','the home order')+'.';}],
    [/^Las colecciones de inicio de Nuvio no se cambiaron: ([\s\S]*)\.$/,function(m,a){return 'The Nuvio home collections were not changed: '+translate(a)+'.';}],
    [/^Colecciones de inicio de Nuvio: no se cambiaron \(([\s\S]*)\)$/,function(m,a){return 'Nuvio home collections: not changed ('+translate(a)+')';}],
    [/^✗ «(.+?)»: no se pudo copiar \(([\s\S]*?)\)\.( Ese perfil quedó como estaba\.)?$/,function(m,a,b,c){return '✗ “'+a+'”: could not copy ('+translate(b)+').'+(c?' That profile was left as it was.':'');}],
    [/^No se pudo actualizar AIOStreams; se dejó como estaba\. ([\s\S]*)$/,'Could not update AIOStreams; it was left as it was. $1'],
    [/^No se pudo leer tu AIOStreams: ([\s\S]*)$/,'Could not read your AIOStreams: $1'],
    [/^Configuración: (?:Tamtaro (\S+)|versión actual) →$/,function(m,v){return 'Configuration: '+(v?'Tamtaro '+v:'current version')+' →';}],
    [/^✓ Catálogos conservados: (\d+)\.( No se pudieron conservar \(agregados a mano\): (.+)\.)?$/,function(m,n,x,l){return '✓ Catalogs kept: '+n+'.'+(x?' Could not be kept (added by hand): '+l+'.':'');}],
    [/^Se conservan: ([\s\S]+)$/,function(m,a){return 'Kept: '+a.replace('modo gratuito (sin Debrid)','free mode (no Debrid)').replace('clave TMDB','TMDB key').replace('clave TVDB','TVDB key');}],
    [/^Idioma: (.+?) \((el que elegiste al crearlo|el elegido en Preferencias; cámbialo ahí si quieres otro)\)$/,function(m,l,w){return 'Language: '+l+(w[3]==='q'?' (the one you chose when creating it)':' (the one chosen in Preferences; change it there if you want another)');}],
    [/^✓ AIOStreams actualizado a Tamtaro (\S+)\. Respaldo: (.+)\. Cierra y vuelve a abrir (.+) para verlo\.$/,'✓ AIOStreams updated to Tamtaro $1. Backup: $2. Close and reopen $3 to see it.'],
    [/^✓ Clave recordada en este navegador\.$/,'✓ Password remembered in this browser.'],
    [/^Así quedará tu (Stremio|Nuvio)$/,'How your $1 will look'],
    [/^La clave fue rechazada por (.*?)\.$/,'The key was rejected by $1.'],
    [/^Complementos instalados \((.*)\)$/,'Installed addons ($1)'],
    [/^(.*) · (\d+) complementos$/,'$1 · $2 addons'],
    [/^Actualiza de una vez (.*)\. Antes de cada cambio se guarda un respaldo\. Si prefieres ir por partes, usa los bloques de más abajo\.$/,function(m,a){return 'Updates in one go: '+a.replace(/(\d+) complementos? con versión nueva/,function(x,n){return n+(n==='1'?' add-on':' add-ons')+' with a new version';}).replace('tu AIOStreams (plantilla Tamtaro vigente; conserva tus servicios, claves y formato)','your AIOStreams (current Tamtaro template; keeps your services, keys and format)').replace(' y ',' and ')+'. A backup is saved before each change. If you\'d rather go step by step, use the blocks below.';}],
    [/^(?:✓|✗|⚠) (?:\d+ complementos? actualizados?\.|Los complementos ya estaban al día\.|AIOStreams actualizado\.|AIOStreams: |Complementos: |No respondieron, )[\s\S]*$/,function(m){return m
      .replace(/(\d+) complementos? actualizados?\./g,function(x,n){return n+(n==='1'?' add-on':' add-ons')+' updated.';})
      .replace('No respondieron, así que no se pudo comprobar su versión: ','Did not respond, so their version could not be checked: ')
      .replace('Los complementos ya estaban al día.','The add-ons were already up to date.')
      .replace('AIOStreams actualizado.','AIOStreams updated.')
      .replace('AIOStreams: falta su clave de edición. Escríbela abajo, en «AIOStreams: ponerlo al día», y pulsa de nuevo.','AIOStreams: its edit key is missing. Enter it below, under “AIOStreams: bring it up to date”, and press again.')
      .replace('Complementos: ','Add-ons: ').replace('Actualizando AIOStreams…','Updating AIOStreams…')
      .replace(/Cierra y vuelve a abrir (\S+) para verlo\./,'Close and reopen $1 to see it.');}],
    [/^Aún estás en «(.*)»\. Escribe el PIN y pulsa «(.*)» para cambiar\.$/,function(m,a,b){return 'You are still on “'+a+'”. Enter the PIN and press “'+translate(b)+'” to switch.';}],
    [/^Plantilla a aplicar: Tamtaro (\S+) · formato (.*)$/,'Template to apply: Tamtaro $1 · $2 format'],
    [/^AIOStreams anterior: (.*)$/,function(m,a){return 'Previous AIOStreams: '+translate(a);}],
    [/^AIOStreams detectado en otra instancia \((.*)\)$/,'AIOStreams found on another instance ($1)'],
    [/^AIOStreams detectado en (.*)$/,'AIOStreams found on $1'],
    [/^Servicios AIOStreams actuales: (.*)$/,'Current AIO services: $1'],
    [/^AIOStreams no detectado → se creará uno nuevo\.$/,'No AIOStreams found → a new one will be created.'],
    [/^Instancia AIOStreams: (.*?) → (\S+) \((.*)\)\.$/,function(m,a,b,c){return 'AIOStreams instance: '+translate(a)+' → '+b+' ('+translate(c)+').';}],
    [/^Cambios automáticos \((.*)\)$/,'Automatic changes ($1)'],
    [/^Verificación (Stremio|Nuvio): (.*)$/,function(m,a,b){return a+' check: '+translate(b);}],
    [/^Complementos protegidos: (.*)$/,'Addons protected: $1'],
    [/^Respaldo verificado\. (.*)$/,function(m,a){return 'Backup verified. '+translate(a);}],
    [/^← Volver (.*)$/,'← Back $1'],
    [/^No se aplicó completamente: (.*)\. El respaldo verificado sigue disponible\.$/,'Could not fully apply the setup: $1. The verified backup is still available.'],
    [/^No se aplicó completamente: (.*)$/,'Could not fully apply the setup: $1'],
    [/^Elige la cuenta de (.*?) y vuelve a conectar\.$/,'Choose your $1 account and connect again.'],
    [/^Comprueba qué se añadirá, reemplazará o conservará antes de cambiar (.*)\.$/,'Review what will be added, replaced, or kept before changing $1.'],
    [/^Aplicar en (.*)$/,'Apply to $1'],
    [/^Copia de seguridad: (.*)$/,'Backup: $1'],
    [/^AIOStreams: (.*)$/,'AIOStreams: $1'],
    [/^AIOMetadata: (.*)$/,'AIOMetadata: $1'],
    [/^¡Lo lograste! (.*) está configurado$/,'You did it! $1 is set up'],
    [/^(.*?) está seleccionado y se actualizará con la configuración del wizard\.$/,'$1 is selected and will be updated with the wizard settings.'],
    [/^Guarda la lista de URL para reinstalar los complementos más adelante\. El respaldo de (.*?) permite restaurar la colección anterior\.$/,'Save the URL list to reinstall addons later. The $1 backup can restore the previous collection.'],
    [/^La colección instalada no coincide con el plan; se restaurará la anterior$/,'The installed addon list does not match the plan; the previous list will be restored'],
    [/^AIOStreams destino (.*)$/,'Target AIO $1'],
    [/^Creado: (.*)$/,'Created: $1'],
    [/^Se creará un AIOStreams nuevo y se reemplazará su entrada en Stremio\. En «Cambios automáticos» puedes revisar cada complemento; la URL anterior queda en el respaldo\.$/,'A new AIO will be created and replace its Stremio entry. See “Automatic changes” to review each addon; the old URL remains in the backup.'],
    [/^Se creará un AIOStreams nuevo y se reemplazará su entrada en tu perfil de Nuvio\. En «Cambios automáticos» puedes revisar cada complemento; la URL anterior queda en el respaldo\.$/,'A new AIO will be created and replace its entry in your Nuvio profile. See “Automatic changes” to review each addon; the old URL remains in the backup.']
  ];
  patterns.unshift(...checkPatterns);
  patterns.push(
    [/^Ingresa el acceso de (.*)\.$/,'Enter your $1 credentials.'],
    [/^No se pudo conectar: ([\s\S]+)$/,function(m,a){return 'Could not connect: '+translate(a);}],
    [/^No se completó la instalación en (.*): (.*)$/,'Could not finish installing in $1: $2'],
    [/^Copiar (Stremio|Nuvio) → (Stremio|Nuvio)$/,'Copy $1 → $2'],
    [/^Configurar mi (Stremio|Nuvio)$/,'Set up my $1'],
    [/^Paso (\d+)\/(\d+)$/,'Step $1/$2'],
    [/^Paso (\d+) de (\d+)$/,'Step $1 of $2'],
    [/^Parte (\d) de (\d)$/,'Part $1 of $2'],
    [/^AIOMetadata no reconoce ese Token ID\. Vuelve a conectar (.+?) y copia el código completo\.$/,'AIOMetadata does not recognize that Token ID. Connect $1 again and copy the full code.'],
    [/^Ese Token ID no es de (.+?)\.$/,'That Token ID is not from $1.'],
    [/^La autorización de (.+?) venció o fue revocada\. Vuelve a conectar (.+?)\.$/,'The $1 authorization expired or was revoked. Connect $2 again.'],
    [/^(Trakt|Simkl|MyAnimeList) conectado como @(.*?)\.$/,'$1 connected as @$2.'],
    [/^(Trakt|Simkl|MyAnimeList) conectado\.$/,'$1 connected.'],
    [/^No se pudo cargar la lista: ([\s\S]+)$/,function(m,a){return 'Could not load the list: '+translate(a);}],
    [/^Se agregarán a «(.+)»:$/,'These will be added to “$1”:'],
    [/^Películas: (\d+) · Episodios y series: (\d+)$/,'Movies: $1 · Episodes and series: $2'],
    [/^Copiado a «(.+)»:$/,'Copied to “$1”:'],
    [/^(\d+) episodios$/,'$1 episodes'],
    [/^T(\d+) E(\d+)$/,'S$1 E$2'],
    [/^y (\d+) más$/,'and $1 more'],
    [/^Copiados (\d+) de (\d+)…$/,'Copied $1 of $2…'],
    [/^Leyendo series: (\d+) de (\d+)…$/,'Reading series: $1 of $2…'],
    [/^No se pudo leer lo visto de (\d+) series: ([\s\S]+)\.$/,'Could not read the watched episodes of $1 series: $2.'],
    [/^(\d+) títulos de Stremio no tienen un identificador que Nuvio reconozca y no se pasan\.$/,'$1 Stremio titles have no identifier that Nuvio recognizes and are not brought over.'],
    [/^«(.+)» ya tiene todo lo visto en «(.+)»\.$/,'“$1” already has everything watched in “$2”.'],
    [/^«(.+)» no tiene nada marcado como visto en Nuvio\.$/,'“$1” has nothing marked as watched in Nuvio.'],
    [/^✓ Listo\. «(.+)» quedó con (\d+) vistos\.$/,'✓ Done. “$1” now has $2 watched.'],
    [/^Nuvio no guardó (\d+) de (\d+)$/,'Nuvio did not save $1 of $2'],
    [/^No se completó la copia: ([\s\S]+)\.$/,function(m,a){return 'The copy did not finish: '+translate(a)+'.';}],
    [/^No se pudo leer lo visto: ([\s\S]+)$/,function(m,a){return 'Could not read the watched history: '+translate(a);}],
    [/^No se pudo deshacer: ([\s\S]+)$/,function(m,a){return 'Could not undo: '+translate(a);}],
    [/^¿Quitar de «(.+)» lo que agregó esta copia\? Lo demás no se toca\.$/,'Remove what this copy added to “$1”? Everything else stays as it is.'],
    [/^✓ Copia deshecha: se quitaron (\d+) de «(.+)»\.(?: Se dejaron (\d+) que cambiaron después o que Nuvio podría borrar con otros episodios\.)?$/,function(m,a,b,c){return '✓ Copy undone: '+a+' removed from “'+b+'”.'+(c?' '+c+' were kept because they changed later or Nuvio might delete other episodes with them.':'');}],
    [/^Aplicando perfil (\d+) de (\d+)…$/,'Applying profile $1 of $2…'],
    [/^Conectado a (Stremio|Nuvio)$/,'Connected to $1'],
    [/^Cuenta: (.*)$/,'Account: $1'],
    [/^No se pudo crear el enlace: ([\s\S]+)$/,function(m,a){return 'Could not create the link: '+translate(a);}],
    [/^Configurar (Stremio|Nuvio) igual que (Stremio|Nuvio)$/,'Set up $1 the same as $2'],
    [/^Trakt conectado como @(.*?)\.$/,'Trakt connected as @$1.'],
    [/^Copiar a (Stremio|Nuvio)$/,'Copy to $1'],
    [/^Entra a tu cuenta de (Stremio|Nuvio)$/,'Sign in to your $1 account'],
    [/^Entrar a (Stremio|Nuvio)$/,'Sign in to $1'],
    [/^Correo de (Stremio|Nuvio)$/,'$1 email'],
    [/^Contraseña de (Stremio|Nuvio)$/,'$1 password'],
    [/^¿Ya lo copiaste antes\? Comprobar si (Stremio|Nuvio) está igual$/,'Copied before? Check whether $1 matches'],
    [/^✓ Entraste a (Stremio|Nuvio)\. Sigue con el paso 2: «Ver qué se copiará»\.$/,'✓ Signed in to $1. Continue with step 2: “See what will be copied”.'],
    [/^✓ Listo\. Copia completada: (Stremio|Nuvio) → (Stremio|Nuvio)\. (Stremio|Nuvio) tiene (\d+) complementos verificados y utiliza el mismo AIOStreams\. (Stremio|Nuvio) quedó intacto\. Respaldo de (Stremio|Nuvio): (.*)\.$/,function(m,a,b,c,d,e,f,g){return '✓ Done. Copy complete: '+a+' → '+b+'. '+c+' has '+d+' verified addons and uses the same AIOStreams. '+e+' remained unchanged. '+f+' backup: '+(g==='guardado en este navegador'?'saved in this browser':g)+'.';}],
    [/^Comparar con (Stremio|Nuvio)$/,'Compare with $1'],
    [/^Respaldo de (Stremio|Nuvio) creado y verificado\.$/,'$1 backup created and verified.'],
    [/^Al aplicar, (Stremio|Nuvio) reemplazará su lista actual \((\d+) complementos\) por (\d+) complementos copiados desde (Stremio|Nuvio)\. Se reutilizará exactamente la misma instancia de AIOStreams\.$/,'When applied, $1 will replace its current list ($2 addons) with $3 addons copied from $4. The exact same AIOStreams instance will be reused.'],
    [/^(Stremio|Nuvio) no se modificará\.$/,'$1 will not be modified.'],
    [/^¿Copiar la configuración de (Stremio|Nuvio) a (Stremio|Nuvio)\? Se reemplazará la lista de (Stremio|Nuvio); su respaldo ya está guardado y (Stremio|Nuvio) no se modificará\.$/,'Copy the setup from $1 to $2? The $3 list will be replaced; its backup is already saved and $4 will not be modified.'],
    [/^Copia completada: (Stremio|Nuvio) → (Stremio|Nuvio)\. (Stremio|Nuvio) tiene (\d+) complementos verificados y utiliza el mismo AIOStreams\. (Stremio|Nuvio) quedó intacto\. Respaldo de (Stremio|Nuvio): (.*)\.$/,'Copy complete: $1 → $2. $3 has $4 verified addons and uses the same AIOStreams. $5 remained unchanged. $6 backup: $7.'],
    [/^No se pudo preparar (Stremio|Nuvio) para recibir la copia: (.*)$/,'Could not prepare $1 to receive the copy: $2'],
    [/^abre (Stremio|Nuvio) \(si ya estaba abierto, ciérralo y vuelve a abrirlo\), busca una película conocida y entra a su ficha\. Deberían aparecer enlaces de AIOStreams en la lista de fuentes\. Si no aparece nada, espera un minuto y vuelve a intentar\.$/,'open $1 (if it was already open, close and reopen it), search for a well-known movie and open its page. AIOStreams links should appear in the sources list. If nothing shows up, wait a minute and try again.'],
    [/^abre (Stremio|Nuvio) \(si ya estaba abierto, ciérralo y vuelve a abrirlo\), busca una película conocida y entra a su ficha\. Deberían aparecer enlaces de AIOStreams en la lista de fuentes\. Si no aparece nada, espera un minuto y vuelve a intentar\. En Nuvio verás además nuevas filas en el inicio: Ver ahora, Géneros, Décadas y más\.$/,'open $1 (if it was already open, close and reopen it), search for a well-known movie and open its page. AIOStreams links should appear in the sources list. If nothing shows up, wait a minute and try again. In Nuvio you will also see new rows on the home screen: Watch now, Genres, Decades and more.'],
    [/^¿Copiar la configuración de este perfil a (\d+) perfil\(es\)\? Sus complementos actuales se reemplazarán; cada uno queda respaldado antes del cambio\.$/,'Copy this profile\'s setup to $1 profile(s)? Their current addons will be replaced; each one is backed up before the change.'],
    [/^No se pudo aplicar: ([\s\S]+)$/,function(m,a){return 'Could not apply: '+translate(a);}],
    [/^Revisión de (\d+) complementos:$/,'Check of $1 addons:'],
    [/^(\d+) responden bien(, (\d+) con problemas)?\.$/,function(m,a,b,c){return a+' working fine'+(c?', '+c+' with problems':'')+'.';}],
    [/^Se revisaron los primeros (\d+)\.$/,'Only the first $1 were checked.'],
    [/^No responde \((.*)\)\.$/,"Not responding ($1)."],
    [/^No responde\.$/,"Not responding."],
    [/^¿Quitar (\d+) complemento\(s\) de tu cuenta\? Antes se guarda un respaldo para poder volver atrás\.$/,'Remove $1 addon(s) from your account? A backup is saved first so you can go back.'],
    [/^✓ Se quitaron: (.*)\. Tu cuenta queda con (\d+) complementos\. Respaldo: (.*)\.$/,'✓ Removed: $1. Your account now has $2 addons. Backup: $3.'],
    [/^No se pudieron quitar: ([\s\S]+)$/,function(m,a){return 'Could not remove: '+translate(a);}],
    [/^No se pudo revisar: ([\s\S]+)$/,function(m,a){return 'Could not check: '+translate(a);}],
    [/^Complementos que sólo tiene (Stremio|Nuvio)$/,'Addons only $1 has'],
    [/^Por defecto se quitan para que (Stremio|Nuvio) quede igual a (Stremio|Nuvio)\. Marca los que quieras conservar\.$/,'By default they are removed so $1 matches $2. Check the ones you want to keep.']
  );  patterns.push(
    [/^Respaldo verificado y plan revisado\. ¿Aplicar la configuración a (.*?)\?$/,'Backup verified and plan reviewed. Apply the setup to $1?'],
    [/^¿Cambiar AIOStreams de (.*?) a (.*?) y aplicar el plan\? El respaldo conservará la instalación anterior\.$/,'Switch AIO from $1 to $2 and apply the plan? The backup will keep the previous installation.'],
    [/^Esto reemplazará la colección actual por (\d+) complementos del JSON\. Antes se creará un respaldo de seguridad\. ¿Continuar\?$/,'This will replace the current addon list with $1 addons from the JSON file. A safety backup will be created first. Continue?'],
    [/^¿Guardar el nuevo orden y los catálogos seleccionados en (.*?)\? El respaldo permite deshacerlo\.$/,'Save the new order and selected catalogs in $1? You can undo this using the backup.'],
  );
  patterns.push(
    [/^Unas (\d+) filas\.( Son demasiadas para Stremio: desmarca grupos hasta dejar (\d+) o menos para continuar\.)?$/,function(m,a,b,c){return 'About '+a+' rows.'+(b?' Too many for Stremio: untick groups until '+c+' or fewer are left to continue.':'');}],
    [/^Elegiste unas (\d+) filas de catálogos y Stremio muestra hasta (\d+)\. Desmarca algunos grupos en «Catálogos de inicio» para continuar\.$/,'You chose about $1 catalog rows and Stremio shows up to $2. Untick some groups under “Home catalogs” to continue.'],
    [/^¿Restablecer (Stremio|Nuvio) a los complementos oficiales\? Se quitarán todos los demás, incluido AIOStreams\. Tu respaldo permite volver atrás\.$/,'Reset $1 to the official addons? All others will be removed, including AIOStreams. Your backup lets you go back.'],
    [/^✓ (Stremio|Nuvio) quedó con (\d+) complementos oficiales\. Para volver atrás, usa «Restaurar este respaldo»\. Para configurar de nuevo, crea otro respaldo\.$/,'✓ $1 now has $2 official addons. To go back, use “Restore this backup”. To set it up again, create another backup.'],
    [/^No se pudo restablecer: ([\s\S]*)$/,function(m,a){return 'Could not reset: '+translate(a);}],
    [/^Catálogos \((\d+)\)$/,'Catalogs ($1)'],
    [/^Tus filas de recomendaciones aparecerán en el inicio a medida que (Stremio|Nuvio) tenga historial\. La primera carga puede tardar un par de minutos\.$/,'Your recommendation rows will appear on the home screen as $1 builds up history. The first load can take a couple of minutes.'],
    [/^No se pudo guardar: ([\s\S]*)$/,function(m,a){return 'Could not save: '+translate(a);}]
  );
  // Compound messages: translate the variable part with the same dictionary.
  patterns.unshift(
    [/^([\s\S]+) Si la sesión guardada venció, vuelve a conectar la cuenta\.$/,function(m,a){return translate(a)+' If the saved session expired, connect the account again.';}],
    [/^No se pudo conectar: ([\s\S]+)$/,function(m,a){return 'Could not connect: '+translate(a);}]
  );
  // Translates a full text (exact dictionary or pattern). Returns undefined if there's no translation.
  function translateWhole(core){
    var value=exact.get(core);
    if(value!==undefined)return value;
    // Server messages to which the page appends a final period.
    if(core.slice(-1)==='.'&&(value=exact.get(core.slice(0,-1)))!==undefined)return value+'.';
    for(var i=0;i<patterns.length;i++){
      if(patterns[i][0].test(core))return core.replace(patterns[i][0],patterns[i][1]);
    }
    // Status messages prefixed with ✓/✗/ⓘ: translate the rest and keep the symbol.
    var mark=core.indexOf('\n')<0&&core.match(/^([✓✗ⓘ⚠]\uFE0F? )([\s\S]+)$/);
    if(mark){var rest=translate(mark[2]);if(rest!==mark[2])return mark[1]+rest;}
    return undefined;
  }
  // Compound texts (several lines or sentences in one node): translated piece by piece,
  // trying the longest span first, so one untranslated sentence doesn't leave everything in Spanish.
  function translateParts(core){
    if(core.indexOf('\n')>=0){
      var lines=core.split('\n'),changed=false;
      var out=lines.map(function(line){var t=translate(line);if(t!==line)changed=true;return t;});
      return changed?out.join('\n'):undefined;
    }
    var parts=core.match(/[^.!?…]+[.!?…]+(?:\s+|$)|[^.!?…]+$/g);
    // If the split doesn't rebuild the exact text (URLs, abbreviations), leave it alone.
    if(!parts||parts.length<2||parts.length>12||parts.join('')!==core)return undefined;
    var result='',any=false,i=0;
    while(i<parts.length){
      var done=false;
      for(var j=parts.length;j>i;j--){
        if(i===0&&j===parts.length)continue;
        var chunk=parts.slice(i,j).join(''),m=chunk.match(/^(\s*)([\s\S]*?)(\s*)$/);
        var t=m[2]?translateWhole(m[2]):undefined;
        if(t!==undefined){result+=m[1]+t+m[3];i=j;done=true;any=true;break;}
      }
      if(!done){result+=parts[i];i++;}
    }
    return any?result:undefined;
  }
  function translate(input){
    var match=String(input).match(/^(\s*)([\s\S]*?)(\s*)$/);
    var core=match[2], value=translateWhole(core);
    if(value===undefined)value=translateParts(core);
    if(value===undefined)value=core;
    return match[1]+value+match[3];
  }
  var nodeState=new WeakMap(),attrState=new WeakMap();
  var locale='es';
  var excluded='SCRIPT,STYLE,CODE,NOSCRIPT,SVG,.watchedTitle';
  function textNode(node){
    if(!node.parentElement||node.parentElement.closest(excluded))return;
    var state=nodeState.get(node);
    if(!state||node.nodeValue!==state.rendered)state={original:node.nodeValue};
    var rendered=locale==='en'?translate(state.original):state.original;
    state.rendered=rendered;nodeState.set(node,state);
    if(node.nodeValue!==rendered)node.nodeValue=rendered;
  }
  function attributes(el){
    if(el.matches('SCRIPT,STYLE,CODE,NOSCRIPT'))return;
    ['placeholder','title','aria-label','data-short','label'].forEach(function(name){
      if(!el.hasAttribute(name))return;
      var data=attrState.get(el)||{};
      var state=data[name];
      if(!state||el.getAttribute(name)!==state.rendered)state={original:el.getAttribute(name)};
      var rendered=locale==='en'?translate(state.original):state.original;
      data[name]={original:state.original,rendered:rendered};attrState.set(el,data);
      if(el.getAttribute(name)!==rendered)el.setAttribute(name,rendered);
    });
  }
  function scan(root){
    if(root.nodeType===3){textNode(root);return;}
    if(root.nodeType!==1 && root.nodeType!==9)return;
    if(root.nodeType===1)attributes(root);
    var walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      var n=walker.currentNode;
      if(n.nodeType===3)textNode(n);else attributes(n);
    }
  }
  var selector=document.getElementById('uiLanguage');
  var originalConfirm=window.confirm.bind(window), originalAlert=window.alert.bind(window);
  window.confirm=function(message){return originalConfirm(locale==='en'?translate(message):message);};
  window.alert=function(message){return originalAlert(locale==='en'?translate(message):message);};
  // Initial language: the one chosen before; otherwise the browser's (Spanish → ES, anything else → EN).
  var browserLangs=(navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||'']).map(function(x){return String(x||'').toLowerCase();});
  var stored=null;
  try{stored=localStorage.getItem('stremio-wizard-ui-language');}catch(_){}
  locale=stored==='en'||stored==='es'?stored:(browserLangs.some(function(x){return x.indexOf('es')===0;})?'es':'en');
  selector.value=locale;
  // Content language (step 3): follows the page's until the user changes it by hand.
  var contentLanguage=document.getElementById('language'), contentLanguageTouched=window.contentLanguageRestored===true;
  if(contentLanguage)contentLanguage.addEventListener('change',function(e){if(e.isTrusted)contentLanguageTouched=true;});
  function syncContentLanguage(){
    if(!contentLanguage||contentLanguageTouched)return;
    var spain=browserLangs.some(function(x){return x==='es-es'||x==='ca'||x.indexOf('ca-')===0;});
    var want=locale==='en'?'en':(spain?'es-ES':'es-MX');
    if(contentLanguage.value===want)return;
    contentLanguage.value=want;
    // Notifies app.js so the audio and subtitle order follows the language. It used to rely on a
    // timer that could fire before this file finished loading.
    contentLanguage.dispatchEvent(new Event('change'));
  }
  function setLanguage(next){
    locale=next==='en'?'en':'es';document.documentElement.lang=locale;
    syncContentLanguage();
    if(typeof syncDocumentTitle==='function')syncDocumentTitle();
    try{localStorage.setItem('stremio-wizard-ui-language',locale);}catch(_){}
    // Language names in the audio and subtitle lists are built in app.js according to the page
    // language: they're redrawn when it changes (2026-12-05).
    if(typeof renderLanguageOrder==='function')renderLanguageOrder();
    if(typeof renderStatsPanel==='function')renderStatsPanel();
    scan(document.body);
    document.querySelectorAll('.guideTopLink:not(.appsTopLink),.guideLink').forEach(function(a){a.href=(locale==='en'?'/guide':'/guia')+(a.dataset.hash||'');});
    document.querySelectorAll('.appsTopLink,.appsFooterLink').forEach(function(a){a.href=locale==='en'?'https://maniac75.com/':'https://maniac75.com/es/';});
    document.querySelectorAll('.nextSteps a[href*="subtitlesync"]').forEach(function(a){a.href='https://subtitlesync.stream/'+(locale==='en'?'':'es/');});
    if(typeof syncFloatingNext==='function')syncFloatingNext();
  }
  selector.addEventListener('change',function(){setLanguage(this.value);});
  var home=document.getElementById('homeLink');
  home.href=location.pathname+location.hash;
  home.addEventListener('click',function(event){event.preventDefault();showWizardStep(1);window.scrollTo({top:0,behavior:'smooth'});});
  var pending=false;
  new MutationObserver(function(){
    if(pending)return;
    pending=true;
    queueMicrotask(function(){pending=false;scan(document.body);});
  }).observe(document.body,{subtree:true,childList:true,characterData:true});
  setLanguage(locale);
})();
