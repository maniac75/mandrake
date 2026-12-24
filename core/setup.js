// Main steps: connect, back up, analyze and apply the config.
import { AIOMETA_BASE, AIO_BASE, isOwnAioBase, logError } from './config.js';
import {
  accountBackups, accountOwnsBackup, addonSummary, backupCollection, backupLabel, buildNuvioCollections,
  collectionFingerprint, fetchJson, fingerprintMatches, getAddonCollection, hashText, isArgentinaTvAddon, mergeNuvioSettings,
  pullNuvioCollections, pullNuvioSettings, pushNuvioCollections, pushNuvioSettings, readBackup, resolveStremioAuth, setAddonCollection, traktAuthUrl,
  uniqueNuvioAddons
} from './accounts.js';
import { basicAuth, buildAioConfig, parseAioManifest, rollbackAioChange } from './aiostreams.js';
import { validateMetadataOptions } from './services.js';
import { savedHomeOrder } from './homeorder.js';
import { addonPlan, isWatchHubId, buildDesiredAddons, configChangePaths, isManagedAddon, isWatchlyAddon, normalizeOptions, nuvioSettingsPatch } from './plan.js';

async function handleAnalyze(body) {
  const options = normalizeOptions(body);
  await validateMetadataOptions(options);
  const auth = await resolveStremioAuth(options);
  const addons = await getAddonCollection(auth);
  let aioPreview = null;
  if (body.preparedBackupId) {
    const prepared = await readBackup(String(body.preparedBackupId));
    if (!accountOwnsBackup(auth, prepared) ||
        !fingerprintMatches(prepared.fingerprint, addons)) {
      throw new Error('El respaldo ya no corresponde a esta cuenta o su colección cambió');
    }
    if (!options.noStreams) {
    const proposed = await buildAioConfig(options);
    aioPreview = {
      resultFormat: options.resultFormat,
      templateVersion: proposed.templateVersion,
      previousProtected: !!prepared.aioSnapshot,
      newInstallation: options.aioInstallMode === 'new',
      changedFields: prepared.aioSnapshot
        ? configChangePaths(prepared.aioSnapshot.config, proposed.config) : null
    };
    const installedAio = findAioAddon(addons);
    if (installedAio && options.aioInstallMode === 'update' && !prepared.aioSnapshot) {
      throw new Error('Para actualizar el AIOStreams existente, adjunta su exportación JSON en el respaldo o elige instalar uno nuevo.');
    }
    const parsedInstalled = installedAio && parseAioManifest(installedAio.transportUrl);
    aioPreview.instance = {
      from: installedAio ? (() => { try { return new URL(installedAio.transportUrl).hostname; } catch { return 'desconocida'; } })() : null,
      to: options.aioInstallMode === 'update' && installedAio && (options.instanceMode === 'keep' || isOwnAioBase(parsedInstalled?.base))
        ? (() => { try { return new URL(installedAio.transportUrl).hostname; } catch { return 'desconocida'; } })()
        : new URL(AIO_BASE).hostname,
      changing: !!installedAio && (options.aioInstallMode === 'new' ||
        (options.instanceMode !== 'keep' && !isOwnAioBase(parsedInstalled?.base)))
    };
    if (parsedInstalled) {
      try {
        const live = await fetchJson(parsedInstalled.base + '/api/v1/user?raw=true', {
          headers: { Authorization: basicAuth(parsedInstalled.uuid, options.aioPassword || parsedInstalled.token) }
        }, 20000);
        const currentConfig = live?.data?.userData;
        if (!currentConfig) throw new Error('La instancia no devolvió la configuración');
        aioPreview.changedFields = configChangePaths(currentConfig, proposed.config);
        let liveStatus = null;
        try { liveStatus = await fetchJson(parsedInstalled.base + '/api/v1/status', {}, 8000); } catch {}
        aioPreview.push = {
          available: true, host: new URL(parsedInstalled.base).hostname,
          version: liveStatus?.data?.version || null, channel: liveStatus?.data?.channel || null,
          expectedHash: hashText(JSON.stringify(currentConfig)),
          proposedHash: hashText(JSON.stringify(proposed.config))
        };
      } catch (error) {
        aioPreview.push = { available: false, reason: 'No pude leer la configuración del AIOStreams instalado' };
      }
    } else if (installedAio) {
      aioPreview.push = { available: false, reason: 'La URL de ese AIOStreams no permite un push verificado desde el wizard' };
    }
    if (options.aioInstallMode === 'new' && installedAio) {
      aioPreview.push = { available: false, reason: 'Elegiste una instalación nueva. Aplicar en ' + (options.platform === 'nuvio' ? 'Nuvio' : 'Stremio') + ' creará otro AIOStreams sin modificar el anterior' };
    } else if (aioPreview.instance.changing) {
      aioPreview.push = { available: false, reason: 'Elegiste cambiar de instancia. Configurar ' + (options.platform === 'nuvio' ? 'Nuvio' : 'Stremio') + ' hará la migración' };
    }
    }
  }

  const aioAddon = addons.find(addon => {
    const name = String(addon?.manifest?.name || '').toLowerCase();
    const url = String(addon?.transportUrl || '').toLowerCase();
    return name.startsWith('aiostreams') || url.includes('aiostreams');
  });

  let aio = null;
  if (aioAddon) {
    const parsed = parseAioManifest(aioAddon.transportUrl);
    let host = '';
    try { host = new URL(aioAddon.transportUrl).hostname; } catch {}
    if (parsed) {
      try {
        const cfg = await fetchJson(parsed.base + '/api/v1/user?raw=true', {
          headers: { 'Authorization': basicAuth(parsed.uuid, options.aioPassword || parsed.token) }
        }, 20000);
        aio = {
          detected: true,
          compatibleInstance: true,
          host,
          uuid: parsed.uuid,
          appliedTemplates: cfg?.data?.userData?.appliedTemplates || [],
          services: (cfg?.data?.userData?.services || []).map(s => s.id)
        };
      } catch {
        aio = { detected: true, compatibleInstance: true, host, uuid: parsed.uuid, unreadable: true };
      }
    } else {
      aio = {
        detected: true,
        compatibleInstance: false,
        host,
        name: aioAddon?.manifest?.name || 'AIOStreams'
      };
    }
  }

  const seenInstalled = new Set();
  const plans = addons.map((addon, index) => {
    const summary = addonSummary([addon])[0];
    const identity = String(summary.id || summary.url || '').trim().toLowerCase();
    const duplicate = !!identity && seenInstalled.has(identity);
    if (identity) seenInstalled.add(identity);
    return { ...summary, index: index + 1, duplicate, ...addonPlan(addon, options) };
  });

  const ids = new Set(addons.map(a => String(a?.manifest?.id || '')));
  const names = new Set(addons.map(a => String(a?.manifest?.name || '').toLowerCase()));
  const additions = [];
  const addIfMissing = (present, name, reason) => {
    if (!present) additions.push({ name, action:'add', reason });
  };

  if (!options.noStreams) addIfMissing(!!aio, 'AIOStreams', 'Se creará el AIOStreams optimizado con Tamtaro y los Debrid seleccionados.');
  addIfMissing(
    [...names].some(n => n.startsWith('aiometadata')),
    'AIOMetadata',
    'Metadata, catálogos y posters.'
  );
  if (options.platform !== 'nuvio') {
    addIfMissing(ids.has('com.linvo.cinemeta'), 'Cinemeta', 'Base oficial para compatibilidad de Stremio.');
    if (options.trailers) addIfMissing(ids.has('org.streailer.trailer'), 'Streailer', 'Trailers y recaps.');
  }
  if (options.subtitles) addIfMissing(ids.has('com.subsense.nepiraw'), 'SubSense', 'Subtítulos multi-fuente.');
  if (options.openSubtitles) addIfMissing(ids.has('community.opensubtitlesv3.pro'), 'OpenSubtitles PRO', 'Proveedor adicional de subtítulos.');
  if (options.subSync) addIfMissing(ids.has('community.subsync'), 'SubSync', 'Corrige subtítulos desfasados por la velocidad del video.');
  if (options.subMaker) addIfMissing(ids.has('com.stremio.submaker'), 'SubMaker', options.geminiKey ? 'Más subtítulos y traducción con IA (Gemini).' : 'Más subtítulos de otras fuentes.');
  if (options.anime) addIfMissing(ids.has('community.anime.kitsu'), 'Anime Kitsu', 'Catálogos y metadata de anime.');
  if (options.watchly) addIfMissing(addons.some(isWatchlyAddon), 'Watchly', 'Recomendaciones personalizadas según lo que ves.');

  const standaloneDefs = [
    ['torrentsdb','com.torrentsdb.addon','TorrentsDB'],
    ['peerflix','com.keopps.peerflix','Peerflix'],
    ['cometa','stremio.cometa.fast','Cometa'],
    ['animes','com.animeflv.stremio.addon','AnimES'],
    ['linkanol','org.spanish.links','Linkañol'],
    ['latinobrid','community.latinobrid','Latinobrid'],
    ['castellanobrid','community.castellanobrid','Castellanobrid']
  ];
  for (const [key,id,label] of standaloneDefs) {
    if ((options.standaloneAddons || []).includes(key)) {
      addIfMissing(
        ids.has(id),
        label,
        ['peerflix','cometa','animes','linkanol','latinobrid','castellanobrid'].includes(key)
          ? 'Complemento de la comunidad española seleccionado.'
          : 'Complemento standalone seleccionado como respaldo o alternativa.'
      );
    }
  }

  return {
    count: addons.length,
    addons: addonSummary(addons),
    plans,
    additions,
    aio,
    aioPreview,
    backups: await accountBackups(auth, body.storedBackups)
  };
}

// Shows which account is connected without exposing the full email on screen.
function maskEmail(value) {
  const m = String(value || '').trim().match(/^([^@\s]{1,64})@([^@\s]{1,255})$/);
  if (!m) return '';
  return m[1].slice(0, Math.min(2, m[1].length - 1 || 1)) + '•••@' + m[2];
}

async function handleConnect(body) {
  const auth = await resolveStremioAuth(body);
  const addons = await getAddonCollection(auth);
  return {
    ok: true,
    mode: auth.mode,
    platform: auth.platform || 'stremio',
    profileId: auth.profileId || 1,
    profiles: auth.profiles || [],
    stremioProfiles: auth.stremioProfiles || [], stremioProfileId: auth.stremioProfileId || '',
    ...(body.rememberOnDevice === true && auth.platform !== 'nuvio' ? { authKey: auth.masterAuthKey || auth.authKey } : {}),
    account: maskEmail(auth.platform === 'nuvio' ? body.email : auth.accountEmail),
    // Temporary Nuvio session (≈1 h) to avoid logging in at every step; kept only in the page's memory.
    ...(auth.platform === 'nuvio' ? { nuvioToken: auth.authKey } : {}),
    count: addons.length,
    addons: addonSummary(addons),
    sourceFingerprint: collectionFingerprint(addons),
    backups: await accountBackups(auth, body.storedBackups)
  };
}

function findAioAddon(addons) {
  return addons.find(addon => {
    const name = String(addon?.manifest?.name || '').toLowerCase();
    const url = String(addon?.transportUrl || '').toLowerCase();
    return name.startsWith('aiostreams') || url.includes('aiostreams');
  });
}

async function readAioSnapshot(addons, supplied, password) {
  const aio = findAioAddon(addons);
  if (!aio) return { needed: false, snapshot: null, manageable: false };
  let host = '';
  try { host = new URL(aio.transportUrl).hostname; } catch {}
  let snapshot = null;
  if (supplied !== undefined && supplied !== null) {
    const config = supplied?.config || supplied?.data?.userData || supplied;
    if (!config || typeof config !== 'object' || Array.isArray(config) ||
        !config.sortCriteria || !Array.isArray(config.services)) {
      throw new Error('La exportación AIOStreams no tiene una configuración válida');
    }
    snapshot = { host, config, source: 'imported' };
  }
  const parsed = parseAioManifest(aio.transportUrl);
  if (!parsed) return { needed: true, snapshot, host, manageable: false,
    reason: 'La URL instalada no permite administrar AIOStreams desde el wizard' };
  try {
    const data = await fetchJson(parsed.base + '/api/v1/user?raw=true', {
      headers: { Authorization: basicAuth(parsed.uuid, password || parsed.token) }
    }, 15000);
    if (!data?.data?.userData) throw new Error('Configuración no disponible');
    if (!snapshot) snapshot = { host, config: data.data.userData, source: 'live' };
    return { needed: true, snapshot, host, manageable: true };
  } catch (error) {
    const needsRaw = /Encrypted password is not accepted here/i.test(error.message);
    return { needed: true, snapshot, host, manageable: false,
      reason: needsRaw
        ? 'Midnight exige la contraseña original de AIOStreams y rechaza el token de la URL'
        : password ? 'La contraseña de AIOStreams no fue aceptada o la instancia no respondió'
          : 'No se pudo autenticar con el token de la URL instalada' };
  }
}

async function handleBackup(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  const aio = await readAioSnapshot(current, body.aioConfig);
  const nuvioCollections = auth.platform === 'nuvio' ? await pullNuvioCollections(auth) : null;
  const nuvioSettings = auth.platform === 'nuvio' ? await pullNuvioSettings(auth) : null;
  const catalogWeights = await savedHomeOrder(auth);
  const backupId = await backupCollection(auth.identity, current, aio.snapshot,
    auth.platform === 'nuvio' ? { nuvioCollections, nuvioSettings } : catalogWeights ? { catalogWeights } : null);
  const verified = await readBackup(backupId);
  const fingerprint = collectionFingerprint(current);

  if (
    verified.accountHash !== hashText(auth.identity) ||
    verified.fingerprint !== fingerprint ||
    !Array.isArray(verified.addons) ||
    verified.addons.length !== current.length
  ) {
    throw new Error('El respaldo se creó pero no pasó la verificación de integridad');
  }

  return {
    ok: true,
    verified: true,
    backupId,
    backupLabel: backupLabel(verified),
    createdAt: verified.createdAt,
    count: current.length,
    fingerprint: fingerprint.slice(0, 12),
    aio: { needed: aio.needed, protected: !!aio.snapshot, manageable: aio.manageable,
      reason: aio.reason || null, source: aio.snapshot?.source || null,
      host: aio.host || aio.snapshot?.host || null },
    portable: { result: { addons: current }, aioConfig: aio.snapshot?.config || null }
  };
}

async function handleConfigure(body) {
  const options = normalizeOptions(body);
  await validateMetadataOptions(options);
  if (!options.noDebrid && options.debrids.length === 0) {
    throw new Error(options.easynews
      ? 'Easynews se suma a un servicio Debrid de torrents: agrega uno, o usa el modo gratuito'
      : 'Agrega al menos un servicio Debrid o usa el modo gratuito');
  }

  const preparedBackupId = String(body.preparedBackupId || '').trim();
  if (!preparedBackupId) throw new Error('Primero crea y verifica el respaldo seguro');

  const auth = await resolveStremioAuth(options);
  const current = await getAddonCollection(auth);
  const preparedBackup = await readBackup(preparedBackupId);

  if (!accountOwnsBackup(auth, preparedBackup)) {
    throw new Error('Ese respaldo pertenece a otra cuenta de Stremio');
  }
  if (!preparedBackup.fingerprint) {
    throw new Error('Ese respaldo es antiguo. Crea un respaldo seguro nuevo antes de configurar');
  }
  if (!fingerprintMatches(preparedBackup.fingerprint, current)) {
    throw new Error('La cuenta cambió después del respaldo. Vuelve a crear el respaldo antes de configurar');
  }

  if (!options.noStreams && options.aioInstallMode === 'update' && findAioAddon(current) &&
      !preparedBackup.aioSnapshot) {
    throw new Error('Para actualizar el AIOStreams existente, respalda primero sus ajustes o elige una instalación nueva.');
  }

  const backupId = preparedBackupId;
  let built;
  try { built = await buildDesiredAddons(options, current, auth); }
  catch (error) { throw new Error('Falló la preparación de los complementos: ' + error.message); }
  let collectionWritten = false;
  let stage = 'guardar la colección';
  try {
    const identity = addon => String(addon?.manifest?.id || '').trim().toLowerCase() ||
      String(addon?.transportUrl || '').trim().toLowerCase();
    const desiredIds = new Set(built.desired.map(identity).filter(Boolean));
    const selected = Array.isArray(options.keepIndices) ? new Set(options.keepIndices) : null;
    const seen = new Set(desiredIds);
    const installingArgentinaTv = built.desired.some(isArgentinaTvAddon);
    const preserved = current.filter((addon, index) => {
      if (installingArgentinaTv && isArgentinaTvAddon(addon)) return false;
      if (selected ? !selected.has(index) : (
        // "No sources": without an explicit choice, stream addons (AIOStreams included) are kept.
        (isManagedAddon(addon) && !addonPlan(addon, options).keep) ||
        (options.removeWatchHub && isWatchHubId(String(addon?.manifest?.id || '')))
      )) return false;
      const key = identity(addon);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const managedCount = auth.platform === 'nuvio'
      ? uniqueNuvioAddons(built.desired).length : built.desired.length;
    const finalAddons = auth.platform === 'nuvio'
      ? uniqueNuvioAddons([...built.desired, ...preserved])
      : [...built.desired, ...preserved];
    collectionWritten = true;
    try { await setAddonCollection(auth, finalAddons); }
    catch (error) {
      if (auth.platform !== 'nuvio') throw error;
      // The RPC may return 500 after having written; check before restoring.
      try {
        const afterError = await getAddonCollection(auth);
        if (JSON.stringify(afterError.map(a => a.transportUrl)) !==
            JSON.stringify(finalAddons.map(a => a.transportUrl))) throw error;
      } catch (readError) { throw error; }
    }
    stage = 'verificar la colección';
    const installed = await getAddonCollection(auth);
    const urls = list => list.map(a => String(a.transportUrl || ''));
    if (JSON.stringify(urls(installed)) !== JSON.stringify(urls(finalAddons))) {
      throw new Error('La colección instalada no coincide con el plan; se restaurará la anterior');
    }
    let collections = null;
    if (auth.platform === 'nuvio' && options.nuvioCollections) {
      try {
        const list = await buildNuvioCollections(options);
        if (list.length) { await pushNuvioCollections(auth, list); collections = { applied: true, count: list.length }; }
      } catch (error) {
        logError('Colecciones Nuvio:', error);
        collections = { applied: false, error: String(error?.message || error).slice(0, 160) };
      }
    }
    // Nuvio app settings: only if the backup managed to save the previous settings.
    let nuvioSettings = null;
    const settingsPatch = auth.platform === 'nuvio' ? nuvioSettingsPatch(options) : null;
    if (settingsPatch) {
      try {
        if (!preparedBackup.nuvioSettings) throw new Error('el respaldo no tiene los ajustes anteriores; vuelve a crear el respaldo');
        const current = await pullNuvioSettings(auth);
        if (!current) throw new Error('no se pudieron leer los ajustes actuales');
        const platforms = await pushNuvioSettings(auth, mergeNuvioSettings(current, settingsPatch));
        nuvioSettings = { applied: platforms.length > 0, platforms, instantDebrid: settingsPatch.instantDebrid };
      } catch (error) {
        logError('Ajustes Nuvio:', error);
        nuvioSettings = { applied: false, error: String(error?.message || error).slice(0, 160) };
      }
    }
    const [aioStatus, metadataStatus] = await Promise.allSettled([
      built.aio ? fetchJson(new URL(built.aio.addon.transportUrl).origin + '/api/v1/status', {}, 10000) : Promise.resolve(null),
      fetchJson(AIOMETA_BASE + '/api/config', {}, 10000)
    ]);

    return {
      ok: true,
      collections,
      nuvioSettings,
      platform: auth.platform || 'stremio',
      profileId: auth.profileId || null,
      profiles: auth.platform === 'nuvio' ? (auth.profiles || []).map(p => ({ id: Number(p.profile_index), name: p.name || p.profile_name || ('Perfil ' + p.profile_index) })) : [],
      backupId,
      backupLabel: backupLabel(preparedBackup),
      total: finalAddons.length,
      managed: managedCount,
      preserved: finalAddons.length - managedCount,
      addons: addonSummary(installed),
      verification: { collection: true,
        aioOnline: built.aio ? aioStatus.status === 'fulfilled' : null,
        metadataOnline: metadataStatus.status === 'fulfilled' },
      noStreams: options.noStreams,
      aio: built.aio ? {
        mode: built.aio.mode,
        backupServer: built.aio.backupServer === true,
        templateVersion: built.aio.templateVersion,
        recovery: built.aio.recovery
      } : null,
      metadataReused: built.metadataReused,
      skippedAddons: built.skippedAddons,
      keptCatalogs: built.keptCatalogs, keptMissing: built.keptMissing,
      watchly: options.watchly ? { installed: built.watchlyInstalled, reused: built.watchlyReused } : null,
      trakt: auth.platform === 'nuvio' ? null : { connected: auth.traktConnected, authUrl: traktAuthUrl(auth.stremioUserId) },
      sourceFingerprint: collectionFingerprint(installed)
    };
  } catch (error) {
    let restoreFailed = false;
    if (collectionWritten) {
      try { await setAddonCollection(auth, current); }
      catch (restoreError) {
        restoreFailed = true;
        logError('Falló restauración ' + (auth.platform === 'nuvio' ? 'Nuvio' : 'Stremio') + ':', restoreError.message);
      }
    }
    let aioRollbackFailed = false;
    try { await rollbackAioChange(built.aio?.rollback); }
    catch (rollbackError) {
      aioRollbackFailed = true;
      logError('Falló rollback AIOStreams:', rollbackError.message);
    }
    const restoration = restoreFailed ? ' No se pudo confirmar la restauración automática; comprueba el perfil antes de reintentar.' : '';
    const aioNotice = aioRollbackFailed ? ' La limpieza del AIOStreams nuevo tampoco se confirmó.' : '';
    const wrapped = new Error('No se pudo ' + stage + ' en ' + (auth.platform === 'nuvio' ? 'Nuvio' : 'Stremio') + ': ' + error.message + '.' + restoration + aioNotice);
    // Keep the short failure code of the original error for the anonymous logs.
    for (const key of ['service', 'reason', 'httpStatus', 'upstreamCode', 'logDetail']) if (error?.[key] !== undefined) wrapped[key] = error[key];
    if (error?.reason === 'invalid_manifest' && wrapped.logDetail) {
      // Was it one of the addons the user already had (kept as is), or one the wizard built?
      wrapped.logDetail.kept = !!error.badUrl && current.some(a => a?.transportUrl === error.badUrl);
    }
    throw wrapped;
  }
}

export {
  findAioAddon, handleAnalyze, handleBackup, handleConfigure, handleConnect
};
