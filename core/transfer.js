// Copying between Stremio, Nuvio and profiles; home order, reset and restore.
import crypto from 'node:crypto';
import { FACTORY_KEYS, PRESET_URL, logError } from './config.js';
import {
  accountOwnsBackup, addonSummary, backupCollection, backupLabel, buildNuvioCollections, collectionFingerprint,
  deepClone, fetchJson, fingerprintMatches, getAddonCollection, hashText, nuvioUrlKey, pullNuvioCollections,
  pullNuvioSettings, pushNuvioCollections, pushNuvioSettings, putBack, readBackup, resolveStremioAuth, setAddonCollection, uniqueNuvioAddons, withBackup
} from './accounts.js';
import { presetAddon } from './services.js';
import { createWatchlyAddon, isWatchlyAddon, normalizeOptions } from './plan.js';
import { findAioAddon } from './setup.js';
import { homeOrderForBackup, restoreHomeOrder } from './homeorder.js';
import { isAioMetadataAddon } from './review.js';

function recordTransferActivity(activity) {
  try {
    console.log(JSON.stringify({ at: new Date().toISOString(), ...activity }));
  } catch (error) {
    logError('Could not write transfer activity:', error.message);
  }
}

function wizardCoreKind(addon) {
  if (findAioAddon([addon])) return 'aiostreams';
  if (isAioMetadataAddon(addon)) return 'aiometadata';
  return isWatchlyAddon(addon) ? 'watchly' : '';
}

// Addons that exist only in the target (not from the source, nor the skipped built-ins).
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
    throw new Error('Nuvio contiene complementos cuyo manifiesto no responde. No se copiarán datos incompletos a Stremio.');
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
  const backupId = await backupCollection(targetAuth.identity, targetCurrent, null,
    targetPlatform === 'nuvio' ? { nuvioCollections: targetCollections } : await homeOrderForBackup(targetAuth));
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
  try {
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
        if (list.length && !Array.isArray(backup.nuvioCollections)) throw new Error('el respaldo no pudo guardar las colecciones que tenías, así que no se cambiaron');
        if (list.length) { await pushNuvioCollections(targetAuth, list); collections = { applied: true, count: list.length }; }
      } catch (error) {
        logError('Colecciones Nuvio en copia:', error);
        collections = { applied: false, error: String(error?.message || error).slice(0, 160) };
      }
    }
    return { ok: true, backupId, backupLabel: backupLabel(backup), platform: targetPlatform, watchly: watchlyNote,
      total: installed.length, addons: addonSummary(installed), collections,
      aioUrlReused: findAioAddon(installed)?.transportUrl };
  } catch (error) {
    const restoration = await putBack(targetAuth, targetCurrent);
    throw new Error('No se pudo copiar la colección en ' + targetPlatform +
      ': ' + error.message + '.' + restoration + ' La cuenta de origen no se modificó.');
  }
}

// Orders addons and, on Stremio, hides catalogs. Requires the prepared backup.
async function handleOrganize(body) {
  const auth = await resolveStremioAuth(body);
  const current = await getAddonCollection(auth);
  const nuvio = auth.platform === 'nuvio';
  const backup = await readBackup(String(body.preparedBackupId || ''));
  if (!accountOwnsBackup(auth, backup) || !fingerprintMatches(backup.fingerprint, current)) {
    throw new Error('Crea un respaldo nuevo de la colección actual antes de organizar');
  }
  const order = body.order;
  if (!Array.isArray(order) || order.length !== current.length ||
      new Set(order).size !== current.length ||
      order.some(i => !Number.isInteger(i) || i < 0 || i >= current.length)) {
    throw new Error('El orden de complementos no es válido');
  }
  // Nuvio stores only each addon's URL: catalogs are chosen inside the app.
  const catalogChoices = nuvio ? {} : (body.catalogChoices || {});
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
      sourceFingerprint: collectionFingerprint(actual) };
  } catch (error) {
    error.message = (String(error.message).replace(/\.$/, '') + '.' + await putBack(auth, current));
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
    error.message = (String(error.message).replace(/\.$/, '') + '.' + await putBack(auth, current));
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
    let current = null, backupId = null;
    try {
      current = await getAddonCollection(target);
      const previousCollections = await pullNuvioCollections(target);
      const previousSettings = await pullNuvioSettings(target);
      backupId = await backupCollection(target.identity, current, null, { nuvioCollections: previousCollections, nuvioSettings: previousSettings });
      await setAddonCollection(target, source);
      const after = await getAddonCollection(target);
      if (JSON.stringify(urls(after)) !== JSON.stringify(urls(source))) {
        const notice = await putBack(target, current);
        throw new Error(notice ? 'el perfil no quedó igual al de origen.' + notice : 'el perfil no quedó igual al de origen; se restauró su lista anterior');
      }
      let collections = false;
      // Collections and app settings are copied only if the profile's backup managed to save the previous ones.
      const collectionsSkipped = body.includeCollections !== false && (!sourceCollections || (sourceCollections.length > 0 && !previousCollections));
      if (sourceCollections?.length && previousCollections) {
        try { await pushNuvioCollections(target, sourceCollections); collections = true; }
        catch (error) { logError('Colecciones en perfil', profileId, error); }
      }
      let settings = false;
      if (sourceSettings && previousSettings) {
        try { settings = (await pushNuvioSettings(target, sourceSettings)).length > 0; }
        catch (error) { logError('Ajustes en perfil', profileId, error); }
      }
      const backup = await readBackup(backupId);
      results.push({ profileId, name, ok: true, backupId, backupLabel: backupLabel(backup), total: after.length, collections, collectionsSkipped, settings });
    } catch (error) {
      results.push({ profileId, name, ok: false, ...(backupId ? { backupId } : {}), error: String(error?.message || error).slice(0, 200) });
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
  // A home-order backup carries no addons: restoring it here would empty the account.
  if (backup.kind === 'home-order') throw new Error('Ese respaldo sólo guarda el orden del inicio, no tus complementos');
  await setAddonCollection(auth, backup.addons);
  // The home order saved with those addons comes back with them (Stremio, paid accounts).
  const homeOrderRestored = await restoreHomeOrder(auth, backup.catalogWeights);
  // What the backup should have brought back and did not: a failed write, or something it could not read when it was made.
  const notRestored = [];
  if (auth.platform !== 'nuvio' && (backup.homeOrderUnread || homeOrderRestored === false)) notRestored.push('homeOrder');
  if (auth.platform === 'nuvio' && backup.nuvioCollections === null) notRestored.push('collections');
  if (auth.platform === 'nuvio' && backup.nuvioSettings === null) notRestored.push('settings');
  let collectionsRestored = false;
  if (auth.platform === 'nuvio' && Array.isArray(backup.nuvioCollections)) {
    try { await pushNuvioCollections(auth, backup.nuvioCollections); collectionsRestored = true; }
    catch (error) { logError('No se restauraron las colecciones Nuvio:', error); notRestored.push('collections'); }
  }
  let settingsRestored = false;
  if (auth.platform === 'nuvio' && backup.nuvioSettings && typeof backup.nuvioSettings === 'object') {
    try { settingsRestored = (await pushNuvioSettings(auth, backup.nuvioSettings)).length > 0; }
    catch (error) { logError('No se restauraron los ajustes Nuvio:', error); notRestored.push('settings'); }
  }
  return { ok: true, restored: backup.addons.length, createdAt: backup.createdAt, collectionsRestored, settingsRestored, homeOrderRestored: homeOrderRestored === true, notRestored,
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
  await withBackup(safetyBackupId, () => setAddonCollection(auth, addons));
  return {
    ok: true,
    restored: addons.length,
    safetyBackupId
  };
}

export {
  handleFactoryReset, handleNuvioApplyProfiles, handleOrganize, handleRestore,
  handleRestoreJson, handleTransferApply, handleTransferCheck, handleTransferPreview
};
