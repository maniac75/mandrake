// Copying between Stremio, Nuvio and profiles; home order, reset and restore.
import crypto from 'node:crypto';
import { FACTORY_KEYS, PRESET_URL, isOwnAioBase, logError } from './config.js';
import {
  accountOwnsBackup, addonSummary, backupCollection, backupLabel, buildNuvioCollections, collectionFingerprint,
  deepClone, fetchJson, fingerprintMatches, getAddonCollection, hashText, nuvioUrlKey, pullNuvioCollections,
  pullNuvioSettings, pushNuvioCollections, pushNuvioSettings, readBackup, resolveStremioAuth, setAddonCollection, uniqueNuvioAddons
} from './accounts.js';
import { basicAuth, buildAioConfig, parseAioManifest } from './aiostreams.js';
import { presetAddon, validateMetadataOptions } from './services.js';
import { createWatchlyAddon, isWatchlyAddon, normalizeOptions } from './plan.js';
import { findAioAddon } from './setup.js';
import { restoreHomeOrder, savedHomeOrder } from './homeorder.js';
import { isAioMetadataAddon } from './review.js';

function recordTransferActivity(activity) {
  try {
    console.log(JSON.stringify({ at: new Date().toISOString(), ...activity }));
  } catch (error) {
    logError('Could not write transfer activity:', error.message);
  }
}

// Addons that exist only in the target (not from the source, nor the skipped built-ins).
function wizardCoreKind(addon) {
  if (findAioAddon([addon])) return 'aiostreams';
  if (isAioMetadataAddon(addon)) return 'aiometadata';
  return isWatchlyAddon(addon) ? 'watchly' : '';
}

function transferTargetOnly(source, targetCurrent) {
  const sourceKeys = new Set(source.map(nuvioUrlKey));
  const sourceIds = new Set(source.map(a => String(a?.manifest?.id || '').toLowerCase()).filter(Boolean));
  const skip = new Set(['com.linvo.cinemeta', 'org.streailer.trailer']);
  return targetCurrent.filter(addon => {
    const id = String(addon?.manifest?.id || '').toLowerCase();
    return !skip.has(id) && !sourceKeys.has(nuvioUrlKey(addon)) && !(id && sourceIds.has(id));
  });
}

function transferDesired(source, targetCurrent, targetPlatform, keepTargetUrls) {
  const sourceAddons = source.map(addon => {
    const { _nuvio, sort_order, ...clean } = addon;
    return clean;
  });
  const keep = new Set((Array.isArray(keepTargetUrls) ? keepTargetUrls : []).map(u => nuvioUrlKey({ transportUrl: String(u) })));
  const kept = transferTargetOnly(source, targetCurrent).filter(addon => keep.has(nuvioUrlKey(addon)))
    .map(addon => { const { _nuvio, sort_order, ...clean } = addon; return clean; });
  if (targetPlatform === 'nuvio') {
    return uniqueNuvioAddons([...sourceAddons.filter(addon =>
      !['com.linvo.cinemeta', 'org.streailer.trailer'].includes(addon?.manifest?.id)), ...kept]);
  }
  // Stremio retains its own built-in metadata and trailer addons when Nuvio is the source.
  const builtins = targetCurrent.filter(addon =>
    ['com.linvo.cinemeta', 'org.streailer.trailer'].includes(addon?.manifest?.id));
  const seen = new Set();
  return [...builtins, ...sourceAddons, ...kept].filter(addon => {
    const id = String(addon?.manifest?.id || '').toLowerCase();
    const key = id || nuvioUrlKey(addon);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function transferContext(body) {
  const sourcePlatform = body?.source?.platform === 'nuvio' ? 'nuvio' : 'stremio';
  const targetPlatform = body?.target?.platform === 'nuvio' ? 'nuvio' : 'stremio';
  const profileCopy = sourcePlatform === 'stremio' && targetPlatform === 'stremio';
  if (profileCopy && String(body?.source?.stremioProfileId || '') === String(body?.target?.stremioProfileId || '')) {
    throw new Error('Elige un perfil distinto al de origen');
  }
  if (sourcePlatform === targetPlatform && !profileCopy) throw new Error('Selecciona la otra plataforma');
  const sourceAuth = await resolveStremioAuth(body.source);
  const source = await getAddonCollection(sourceAuth);
  if (!body.sourceFingerprint || !fingerprintMatches(body.sourceFingerprint, source)) {
    throw new Error('La lista de origen cambió desde la instalación. Revísala antes de copiar.');
  }
  if (sourcePlatform === 'nuvio' && targetPlatform === 'stremio' &&
      source.some(addon => String(addon?.manifest?.id || '').startsWith('nuvio.existing.'))) {
    throw new Error('Nuvio contiene complementos cuyo manifiesto no responde. No se copiaran datos incompletos a Stremio.');
  }
  const targetAuth = await resolveStremioAuth(body.target);
  if (profileCopy && targetAuth.identity === sourceAuth.identity) throw new Error('Elige un perfil distinto al de origen');
  const targetCurrent = await getAddonCollection(targetAuth);
  // Copy to another profile: the user can choose which addons to copy (all by default).
  const include = profileCopy && Array.isArray(body.includeUrls) ? new Set(body.includeUrls.map(u => nuvioUrlKey({ transportUrl: String(u) }))) : null;
  const chosen = include ? source.filter(a => include.has(nuvioUrlKey(a))) : source;
  if (include && !chosen.length) throw new Error('Elige al menos un complemento para copiar');
  // Between profiles, an AIOStreams, AIOMetadata or Watchly the target already had is replaced by the copied one:
  // their ids include the config, so without this the profile would end up with two (and duplicate results).
  const replaced = profileCopy ? targetCurrent.filter(a => {
    const kind = wizardCoreKind(a);
    return kind && chosen.some(c => wizardCoreKind(c) === kind && nuvioUrlKey(c) !== nuvioUrlKey(a));
  }) : [];
  const targetBase = replaced.length ? targetCurrent.filter(a => !replaced.includes(a)) : targetCurrent;
  // With a partial selection, everything else the other profile already has is always kept.
  const keepUrls = include ? transferTargetOnly(chosen, targetBase).map(a => a.transportUrl) : body.keepTargetUrls;
  const desired = transferDesired(chosen, targetBase, targetPlatform, keepUrls);
  if (!include && !findAioAddon(desired)) throw new Error('El origen no contiene AIOStreams; no se copiará una lista incompleta.');
  return { source: chosen, targetAuth, targetCurrent, desired, targetPlatform, profileCopy, partial: !!include,
    targetOnly: transferTargetOnly(chosen, targetBase), replaced };
}

async function handleTransferCheck(body) {
  const { targetCurrent, desired, targetPlatform } = await transferContext(body);
  const urls = list => list.map(addon => String(addon.transportUrl || ''));
  const actual = urls(targetCurrent), proposed = urls(desired);
  return { ok: true, platform: targetPlatform,
    matches: JSON.stringify(actual) === JSON.stringify(proposed),
    actualCount: actual.length, proposedCount: proposed.length,
    sameAio: findAioAddon(targetCurrent)?.transportUrl === findAioAddon(desired)?.transportUrl };
}

async function handleTransferPreview(body) {
  const context = await transferContext(body);
  const { targetAuth, targetCurrent, desired, targetPlatform } = context;
  const targetCollections = targetPlatform === 'nuvio' ? await pullNuvioCollections(targetAuth) : null;
  const targetWeights = targetPlatform === 'nuvio' ? null : await savedHomeOrder(targetAuth);
  const backupId = await backupCollection(targetAuth.identity, targetCurrent, null,
    targetPlatform === 'nuvio' ? { nuvioCollections: targetCollections } : targetWeights ? { catalogWeights: targetWeights } : null);
  const backup = await readBackup(backupId);
  if (!accountOwnsBackup(targetAuth, backup) ||
      !fingerprintMatches(backup.fingerprint, targetCurrent) ||
      backup.addons.length !== targetCurrent.length) {
    throw new Error('No se pudo verificar el respaldo de la segunda cuenta');
  }
  recordTransferActivity({event: 'transfer_preview', target: targetPlatform, account: backup.accountHash.slice(0, 12),
    previous: targetCurrent.length, proposed: desired.length});
  return {
    ok: true, backupId, backupLabel: backupLabel(backup), platform: targetPlatform,
    previous: addonSummary(targetCurrent),
    desired: addonSummary(desired),
    targetOnly: addonSummary(context.targetOnly),
    replaced: addonSummary(context.replaced || []).map(a => a.name),
    count: desired.length,
    aioUrlReused: findAioAddon(desired)?.transportUrl
  };
}

async function handleTransferApply(body) {
  const context = await transferContext(body);
  const { targetAuth, targetCurrent, targetPlatform } = context;
  let desired = context.desired;
  const backupId = String(body.backupId || '');
  const backup = await readBackup(backupId);
  if (!accountOwnsBackup(targetAuth, backup) ||
      !fingerprintMatches(backup.fingerprint, targetCurrent)) {
    throw new Error('La segunda cuenta cambió después del respaldo. Revisa el plan de nuevo.');
  }
  // Each Stremio profile gets its own Watchly (Watchly separates profiles by the profile session), so its recommendations come from what that profile watches.
  let watchlyNote = null;
  if (context.profileCopy) {
    const index = desired.findIndex(isWatchlyAddon);
    if (index >= 0) {
      try {
        const own = await createWatchlyAddon(normalizeOptions({ language: body.language || 'es-MX', tmdbMode: body.tmdbKey ? 'personal' : 'instance', tmdbKey: body.tmdbKey || '' }), targetAuth);
        desired = desired.slice(); desired[index] = own; watchlyNote = 'own';
      } catch (error) { logError('Watchly del perfil:', error); watchlyNote = 'shared'; }
    }
  }
  let attempted = false;
  try {
    attempted = true;
    try { await setAddonCollection(targetAuth, desired); }
    catch (error) {
      if (targetPlatform !== 'nuvio') throw error;
      const after = await getAddonCollection(targetAuth);
      if (JSON.stringify(after.map(a => a.transportUrl)) !==
          JSON.stringify(desired.map(a => a.transportUrl))) throw error;
    }
    const installed = await getAddonCollection(targetAuth);
    if (JSON.stringify(installed.map(a => a.transportUrl)) !==
        JSON.stringify(desired.map(a => a.transportUrl))) {
      throw new Error('La lista instalada no coincide con el plan');
    }
    recordTransferActivity({event: 'transfer_verified', target: targetPlatform, account: backup.accountHash.slice(0, 12),
      total: installed.length, aioHash: crypto.createHash('sha256').update(findAioAddon(installed)?.transportUrl || '').digest('hex').slice(0, 12)});
    let collections = null;
    if (targetPlatform === 'nuvio' && body.includeCollections === true) {
      try {
        const tmdbKey = String(body.tmdbKey || '').trim().slice(0, 512);
        const list = await buildNuvioCollections({ language: body.language || 'es-MX', kids: false,
          tmdbMode: tmdbKey && body.includeFranchises !== false ? 'personal' : 'instance', tmdbKey });
        if (list.length) { await pushNuvioCollections(targetAuth, list); collections = { applied: true, count: list.length }; }
      } catch (error) {
        logError('Colecciones Nuvio en copia:', error);
        collections = { applied: false };
      }
    }
    return { ok: true, backupId, backupLabel: backupLabel(backup), platform: targetPlatform, watchly: watchlyNote,
      total: installed.length, addons: addonSummary(installed), collections,
      aioUrlReused: findAioAddon(installed)?.transportUrl };
  } catch (error) {
    let restoration = '';
    if (attempted) {
      try { await setAddonCollection(targetAuth, targetCurrent); }
      catch { restoration = ' No se pudo confirmar la restauración; revisa la segunda cuenta.'; }
    }
    throw new Error('No se pudo copiar la colección en ' + targetPlatform +
      ': ' + error.message + '.' + restoration + ' La cuenta de origen no se modificó.');
  }
}

async function handleAioPush(body) {
  const options = normalizeOptions(body);
  if (options.aioInstallMode === 'new') throw new Error('La actualización directa de AIOStreams no está disponible; el wizard instala uno nuevo.');
  await validateMetadataOptions(options);
  if (!options.debrids.length) throw new Error('Ingresa las claves Debrid antes de actualizar AIOStreams');
  const auth = await resolveStremioAuth(options);
  const current = await getAddonCollection(auth);
  const prepared = await readBackup(String(body.preparedBackupId || ''));
  if (!accountOwnsBackup(auth, prepared) ||
      !fingerprintMatches(prepared.fingerprint, current)) {
    throw new Error('Crea un respaldo de la colección actual antes de actualizar AIOStreams');
  }
  const addon = findAioAddon(current);
  const target = addon && parseAioManifest(addon.transportUrl);
  if (!target) throw new Error('No hay un AIOStreams instalado en una instancia compatible para actualizar');
  if (options.instanceMode !== 'keep' && !isOwnAioBase(target.base)) {
    throw new Error('Elegiste cambiar de instancia: usa Configurar Stremio o elige mantener la actual');
  }
  const headers = {
    'Content-Type': 'application/json',
    Authorization: basicAuth(target.uuid, options.aioPassword || target.token)
  };
  const previous = (await fetchJson(target.base + '/api/v1/user?raw=true',
    { headers }, 30000))?.data?.userData;
  if (!previous) throw new Error('No se pudo leer el AIOStreams instalado');
  if (hashText(JSON.stringify(previous)) !== body.expectedHash) {
    throw new Error('AIOStreams cambió después de la revisión. Revisa nuevamente antes de actualizar');
  }
  const built = await buildAioConfig(options);
  if (hashText(JSON.stringify(built.config)) !== body.proposedHash) {
    throw new Error('El template o las opciones cambiaron. Revisa nuevamente antes de actualizar');
  }
  if (JSON.stringify(previous) === JSON.stringify(built.config)) {
    return { ok: true, unchanged: true, host: new URL(target.base).hostname, manifestChanged: false };
  }
  const backupId = await backupCollection(auth.identity, current, {
    host: new URL(target.base).hostname, config: previous, source: 'pre-push'
  });
  if (!(await readBackup(backupId))?.aioSnapshot?.config) {
    throw new Error('No pude verificar la copia de AIOStreams antes de actualizar');
  }
  let attempted = false;
  try {
    attempted = true;
    await fetchJson(target.base + '/api/v1/user', {
      method: 'PUT', headers, body: JSON.stringify({ config: built.config })
    }, 30000);
    const saved = (await fetchJson(target.base + '/api/v1/user?raw=true',
      { headers }, 30000))?.data?.userData;
    if (!saved || JSON.stringify(saved) !== JSON.stringify(built.config)) {
      throw new Error('AIOStreams no confirmó la configuración enviada');
    }
    let manifestChanged = false;
    try {
      const latestManifest = await fetchJson(target.url, {}, 20000);
      const signature = manifest => JSON.stringify({
        id: manifest?.id, name: manifest?.name,
        resources: manifest?.resources, types: manifest?.types, catalogs: manifest?.catalogs
      });
      manifestChanged = signature(latestManifest) !== signature(addon.manifest);
    } catch {
      manifestChanged = true;
    }
    return { ok: true, backupId, host: new URL(target.base).hostname,
      templateVersion: built.templateVersion, manifestChanged };
  } catch (error) {
    if (attempted) {
      try {
        await fetchJson(target.base + '/api/v1/user', {
          method: 'PUT', headers, body: JSON.stringify({ config: previous })
        }, 30000);
      } catch (rollbackError) {
        throw new Error(error.message + '; además falló la restauración automática: ' +
          rollbackError.message + '. Usa el respaldo descargable para recuperar AIO.');
      }
    }
    throw error;
  }
}

// Orders addons and, on Stremio, hides or renames catalogs.
// Before setup: requires the prepared backup. After install: requires the fingerprint returned by
// the install (the account hasn't changed since) and creates a safety backup before writing.
async function handleOrganize(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  const nuvio = auth.platform === 'nuvio';
  let safetyBackupId = null;
  if (body.expectedFingerprint) {
    if (!fingerprintMatches(String(body.expectedFingerprint), current)) {
      throw new Error('Tus complementos cambiaron desde la instalación. Vuelve a conectar la cuenta antes de personalizar');
    }
    const extra = nuvio ? { nuvioCollections: await pullNuvioCollections(auth) } : null;
    safetyBackupId = await backupCollection(auth.identity, current, null, extra);
  } else {
    const backup = await readBackup(String(body.preparedBackupId || ''));
    if (!accountOwnsBackup(auth, backup) ||
        !fingerprintMatches(backup.fingerprint, current)) {
      throw new Error('Crea un respaldo nuevo de la colección actual antes de organizar');
    }
  }
  const order = body.order;
  if (!Array.isArray(order) || order.length !== current.length ||
      new Set(order).size !== current.length ||
      order.some(i => !Number.isInteger(i) || i < 0 || i >= current.length)) {
    throw new Error('El orden de complementos no es válido');
  }
  // Nuvio stores only each addon's URL: catalogs are chosen inside the app.
  const catalogChoices = nuvio ? {} : (body.catalogChoices || {});
  const catalogNames = nuvio ? {} : (body.catalogNames || {});
  const edited = current.map((addon, index) => {
    const copy = deepClone(addon);
    const original = copy.manifest?.catalogs;
    if (Object.prototype.hasOwnProperty.call(catalogChoices, index)) {
      const selected = catalogChoices[index];
      if (!Array.isArray(selected) || (!Array.isArray(original) && selected.length)) {
        throw new Error('Selección de catálogos inválida');
      }
      if (Array.isArray(original)) {
        const keys = new Set(selected);
        const known = new Set(original.map(c => String(c.type) + ':' + String(c.id)));
        if ([...keys].some(key => !known.has(key))) throw new Error('Catálogo no reconocido');
        if (original.length && !keys.size) throw new Error('Deja al menos un catálogo por complemento');
        copy.manifest.catalogs = original.filter(c => keys.has(String(c.type) + ':' + String(c.id)));
      }
    }
    const names = catalogNames[index];
    if (names && typeof names === 'object' && Array.isArray(copy.manifest?.catalogs)) {
      copy.manifest.catalogs = copy.manifest.catalogs.map(c => {
        const key = String(c.type) + ':' + String(c.id);
        if (!Object.prototype.hasOwnProperty.call(names, key)) return c;
        const name = String(names[key] || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        return name ? { ...c, name } : c;
      });
    }
    return copy;
  });
  const desired = order.map(index => edited[index]);
  try {
    await setAddonCollection(auth, desired);
    const actual = await getAddonCollection(auth);
    const signature = addons => addons.map(a => nuvio ? { url: nuvioUrlKey(a) } : {
      url: a.transportUrl,
      catalogs: (a.manifest?.catalogs || []).map(c => String(c.type) + ':' + String(c.id) + ':' + String(c.name || ''))
    });
    if (JSON.stringify(signature(actual)) !== JSON.stringify(signature(nuvio ? uniqueNuvioAddons(desired) : desired))) {
      throw new Error('La app no confirmó el orden y los catálogos');
    }
    return { ok: true, count: actual.length, addons: addonSummary(actual),
      sourceFingerprint: collectionFingerprint(actual), safetyBackupId };
  } catch (error) {
    try { await setAddonCollection(auth, current); }
    catch (restoreError) { logError('Falló restauración tras organizar:', restoreError.message); }
    throw error;
  }
}

async function handleFactoryReset(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  const backup = await readBackup(String(body.preparedBackupId || ''));
  if (!accountOwnsBackup(auth, backup) || !fingerprintMatches(backup.fingerprint, current)) {
    throw new Error('Crea un respaldo nuevo de la colección actual antes de restablecer');
  }
  const preset = await fetchJson(PRESET_URL, {}, 20000);
  // On Nuvio the PC local-files addon makes no sense.
  const keys = auth.platform === 'nuvio' ? FACTORY_KEYS.filter(k => k !== 'localfiles') : FACTORY_KEYS;
  const desired = keys.map(key => presetAddon(preset, key, 'en'));
  try {
    await setAddonCollection(auth, desired);
    const actual = await getAddonCollection(auth);
    const urls = list => list.map(a => nuvioUrlKey(a));
    if (JSON.stringify(urls(actual)) !== JSON.stringify(urls(desired))) throw new Error('La app no confirmó el restablecimiento');
    return { ok: true, count: actual.length, addons: addonSummary(actual), sourceFingerprint: collectionFingerprint(actual) };
  } catch (error) {
    try { await setAddonCollection(auth, current); }
    catch (restoreError) { logError('Falló restauración tras restablecer:', restoreError.message); }
    throw error;
  }
}

// Copies addons (and optionally collections) from one Nuvio profile to other profiles on the same account.
async function handleNuvioApplyProfiles(body) {
  const auth = await resolveStremioAuth({ ...body, platform: 'nuvio' });
  const known = new Map((auth.profiles || []).map(p => [Number(p.profile_index), p.name || p.profile_name || ('Perfil ' + p.profile_index)]));
  const targets = [...new Set((Array.isArray(body.targetProfiles) ? body.targetProfiles : []).map(Number))]
    .filter(id => id !== auth.profileId && known.has(id)).slice(0, 8);
  if (!targets.length) throw new Error('Elige al menos otro perfil de Nuvio');
  const source = await getAddonCollection(auth);
  if (!findAioAddon(source)) throw new Error('Este perfil todavía no tiene AIOStreams. Configúralo primero con el wizard.');
  const sourceCollections = body.includeCollections === false ? null : await pullNuvioCollections(auth);
  const sourceSettings = body.includeCollections === false ? null : await pullNuvioSettings(auth);
  const urls = list => uniqueNuvioAddons(list).map(a => String(a.transportUrl || ''));
  const results = [];
  for (const profileId of targets) {
    const target = { ...auth, profileId, identity: auth.identity.replace(/:profile:\d+$/, ':profile:' + profileId) };
    const name = known.get(profileId);
    let current = null;
    try {
      current = await getAddonCollection(target);
      const previousCollections = await pullNuvioCollections(target);
      const previousSettings = await pullNuvioSettings(target);
      const backupId = await backupCollection(target.identity, current, null, { nuvioCollections: previousCollections, nuvioSettings: previousSettings });
      await setAddonCollection(target, source);
      const after = await getAddonCollection(target);
      if (JSON.stringify(urls(after)) !== JSON.stringify(urls(source))) {
        await setAddonCollection(target, current).catch(() => {});
        throw new Error('el perfil no quedó igual al de origen; se restauró su lista anterior');
      }
      let collections = false;
      if (Array.isArray(sourceCollections) && sourceCollections.length) {
        try { await pushNuvioCollections(target, sourceCollections); collections = true; }
        catch (error) { logError('Colecciones en perfil', profileId, error); }
      }
      let settings = false;
      // App settings are copied only if the profile's backup managed to save the previous ones.
      if (sourceSettings && previousSettings) {
        try { settings = (await pushNuvioSettings(target, sourceSettings)).length > 0; }
        catch (error) { logError('Ajustes en perfil', profileId, error); }
      }
      const backup = await readBackup(backupId);
      results.push({ profileId, name, ok: true, backupId, backupLabel: backupLabel(backup), total: after.length, collections, settings });
    } catch (error) {
      results.push({ profileId, name, ok: false, error: String(error?.message || error).slice(0, 200) });
    }
  }
  return { ok: results.every(r => r.ok), results };
}

async function handleRestore(body) {
  const backupId = String(body.backupId || '').trim();
  if (!backupId) throw new Error('Falta el respaldo a restaurar');
  const auth = await resolveStremioAuth(body);
  const backup = await readBackup(backupId);
  if (!accountOwnsBackup(auth, backup)) throw new Error('Ese respaldo pertenece a otra cuenta');
  await setAddonCollection(auth, backup.addons);
  // The home order saved with those addons comes back with them (Stremio, paid accounts).
  const homeOrderRestored = await restoreHomeOrder(auth, backup.catalogWeights);
  let collectionsRestored = false;
  if (auth.platform === 'nuvio' && Array.isArray(backup.nuvioCollections)) {
    try { await pushNuvioCollections(auth, backup.nuvioCollections); collectionsRestored = true; }
    catch (error) { logError('No se restauraron las colecciones Nuvio:', error); }
  }
  let settingsRestored = false;
  if (auth.platform === 'nuvio' && backup.nuvioSettings && typeof backup.nuvioSettings === 'object') {
    try { settingsRestored = (await pushNuvioSettings(auth, backup.nuvioSettings)).length > 0; }
    catch (error) { logError('No se restauraron los ajustes Nuvio:', error); }
  }
  return { ok: true, restored: backup.addons.length, createdAt: backup.createdAt, collectionsRestored, settingsRestored, homeOrderRestored,
    aioConfig: backup.aioSnapshot?.config || null,
    aioHost: backup.aioSnapshot?.host || null };
}

async function handleRestoreJson(body) {
  const auth = await resolveStremioAuth(body);
  const addons = body?.addons;
  if (!Array.isArray(addons) || addons.length === 0) {
    throw new Error('El JSON no contiene una colección válida de complementos');
  }
  for (const addon of addons) {
    if (!addon || typeof addon !== 'object' || !addon.transportUrl || !addon.manifest) {
      throw new Error('El JSON contiene un complemento inválido');
    }
  }
  const current = await getAddonCollection(auth);
  const safetyBackupId = await backupCollection(auth.identity, current);
  await setAddonCollection(auth, addons);
  return {
    ok: true,
    restored: addons.length,
    safetyBackupId
  };
}

export {
  handleAioPush, handleFactoryReset, handleNuvioApplyProfiles, handleOrganize, handleRestore,
  handleRestoreJson, handleTransferApply, handleTransferCheck, handleTransferPreview
};
