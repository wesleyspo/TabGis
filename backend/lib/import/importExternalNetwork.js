'use strict';

/**
 * TabGis — Etapa 5 (E5.1 & E5.2): Adaptador de Contingência Smallworld GE / Oracle Spatial & SCADA
 *
 * Responsáveis: helena-scada-gis, pedro-postgis, carlos-web-diagramas
 */

const SMALLWORLD_CLASS_MAP = Object.freeze({
  // Energia Elétrica — GE Smallworld Electric Office (EO)
  eo_circuit_source: { type_id: 1, type_code: 'substation', symbol_code: 'substation', utility_domain: 'electricity' },
  eo_feeder: { type_id: 2, type_code: 'feeder', symbol_code: 'feeder', utility_domain: 'electricity' },
  eo_power_xfrmr: { type_id: 3, type_code: 'transformer', symbol_code: 'transformer', utility_domain: 'electricity' },
  eo_service_point: { type_id: 4, type_code: 'load', symbol_code: 'load', utility_domain: 'electricity' },
  eo_circuit_breaker: { type_id: 5, type_code: 'breaker', symbol_code: 'breaker', utility_domain: 'electricity' },
  eo_recloser: { type_id: 6, type_code: 'recloser', symbol_code: 'recloser', utility_domain: 'electricity' },
  eo_isolating_eqpt: { type_id: 7, type_code: 'switch_nc', symbol_code: 'switch_nc', utility_domain: 'electricity' },
  eo_tie_switch: { type_id: 8, type_code: 'tie_switch_no', symbol_code: 'tie_switch_no', utility_domain: 'electricity' },
  eo_fuse: { type_id: 9, type_code: 'fuse', symbol_code: 'fuse', utility_domain: 'electricity' },
  // Água — Smallworld Water Office
  wo_water_treatment_plant: { type_id: 1, type_code: 'substation', symbol_code: 'substation', utility_domain: 'water' },
  wo_main_valve: { type_id: 7, type_code: 'switch_nc', symbol_code: 'switch_nc', utility_domain: 'water' },
  wo_Boundary_valve: { type_id: 8, type_code: 'tie_switch_no', symbol_code: 'tie_switch_no', utility_domain: 'water' },
  wo_prv_station: { type_id: 3, type_code: 'transformer', symbol_code: 'transformer', utility_domain: 'water' },
  // Gás — Smallworld Gas Office
  go_city_gate: { type_id: 1, type_code: 'substation', symbol_code: 'substation', utility_domain: 'gas' },
  go_shutoff_valve: { type_id: 7, type_code: 'switch_nc', symbol_code: 'switch_nc', utility_domain: 'gas' },
  go_regulator_station: { type_id: 3, type_code: 'transformer', symbol_code: 'transformer', utility_domain: 'gas' },
  // Telecom — Smallworld PNI (Physical Network Inventory)
  pni_olt: { type_id: 1, type_code: 'substation', symbol_code: 'substation', utility_domain: 'telecom' },
  pni_splice_closure: { type_id: 7, type_code: 'switch_nc', symbol_code: 'switch_nc', utility_domain: 'telecom' },
  pni_splitter: { type_id: 3, type_code: 'transformer', symbol_code: 'transformer', utility_domain: 'telecom' },
  pni_cto: { type_id: 4, type_code: 'load', symbol_code: 'load', utility_domain: 'telecom' },
});

/**
 * Converte geometria Oracle Spatial SDO_GEOMETRY (JSON exportado) ou GeoJSON/lat-lng
 * em coordenadas WGS84 `{ lat, lng }` (para ponto) ou `coordinates` (para linha).
 *
 * @param {object} item
 * @returns {{ lat: number|null, lng: number|null, coordinates?: Array<[number, number]> }}
 */
function extractGeometryFromLegacyRecord(item) {
  if (!item || typeof item !== 'object') return { lat: null, lng: null };

  if (Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng))) {
    return { lat: Number(item.lat), lng: Number(item.lng) };
  }

  // Oracle SDO_GEOMETRY JSON: { sdo_gtype: 2001, sdo_point: { x: -46.63, y: -23.55 } }
  // ou { sdo_gtype: 2002, sdo_ordinates: [-46.63, -23.55, -46.62, -23.54] }
  const sdo = item.sdo_geometry || item.SDO_GEOMETRY;
  if (sdo && typeof sdo === 'object') {
    const pt = sdo.sdo_point || sdo.SDO_POINT;
    if (pt && Number.isFinite(Number(pt.x ?? pt.X)) && Number.isFinite(Number(pt.y ?? pt.Y))) {
      return {
        lng: Number(pt.x ?? pt.X),
        lat: Number(pt.y ?? pt.Y),
      };
    }
    const ords = sdo.sdo_ordinates || sdo.SDO_ORDINATES;
    if (Array.isArray(ords) && ords.length >= 2) {
      const coords = [];
      for (let i = 0; i + 1 < ords.length; i += 2) {
        const lng = Number(ords[i]);
        const lat = Number(ords[i + 1]);
        if (Number.isFinite(lng) && Number.isFinite(lat)) {
          coords.push([lng, lat]);
        }
      }
      if (coords.length === 1) {
        return { lng: coords[0][0], lat: coords[0][1] };
      }
      if (coords.length >= 2) {
        return {
          lng: coords[0][0],
          lat: coords[0][1],
          coordinates: coords,
        };
      }
    }
  }

  if (item.geometry && item.geometry.type === 'Point' && Array.isArray(item.geometry.coordinates)) {
    return {
      lng: Number(item.geometry.coordinates[0]),
      lat: Number(item.geometry.coordinates[1]),
    };
  }

  return { lat: null, lng: null };
}

/**
 * Normaliza um pacote de contingência exportado do GE Smallworld / Oracle Spatial
 * para o formato canônico TabGis (`view`, `equipments`, `edges`).
 *
 * @param {object} payload
 * @returns {{ ok: boolean, status?: number, error?: string, normalized?: object }}
 */
function normalizeExternalNetworkPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, status: 400, error: 'Payload must be a JSON object' };
  }
  const viewCode = String(payload.view_code || '').trim();
  const viewName = String(payload.view_name || viewCode).trim();
  if (!viewCode || !/^[a-z0-9_-]{3,64}$/i.test(viewCode)) {
    return {
      ok: false,
      status: 400,
      error: 'view_code is required (alphanumeric/underscore, 3..64 chars)',
    };
  }
  const rawEquipments = Array.isArray(payload.equipments) ? payload.equipments : [];
  if (!rawEquipments.length) {
    return {
      ok: false,
      status: 400,
      error: 'equipments array must contain at least one network asset',
    };
  }

  const domainDefault = String(payload.utility_domain || 'electricity').toLowerCase().trim();
  const equipments = [];

  for (let i = 0; i < rawEquipments.length; i += 1) {
    const raw = rawEquipments[i];
    const code = String(raw.code || raw.sw_urn || raw.location_desc || '').trim();
    if (!code) {
      return { ok: false, status: 400, error: `Equipment at index ${i} is missing code/sw_urn` };
    }
    const swClass = String(raw.sw_class || raw.class_name || '').toLowerCase().trim();
    const mapped = SMALLWORLD_CLASS_MAP[swClass] || {
      type_id: Number(raw.type_id) || 3,
      type_code: String(raw.type_code || 'transformer'),
      symbol_code: String(raw.symbol_code || raw.type_code || 'transformer'),
      utility_domain: domainDefault,
    };
    const geom = extractGeometryFromLegacyRecord(raw);
    const isTie = mapped.type_code === 'tie_switch_no' || raw.normal_open === true;
    const normStatus = isTie ? 2 : 1;
    const curStatus = raw.is_open === true ? 2 : Number(raw.status_0 ?? normStatus);

    equipments.push({
      seq_no: i + 1,
      code,
      label: String(raw.label || raw.name || code).trim(),
      parent_code: raw.parent_code ? String(raw.parent_code).trim() : null,
      sw_class: swClass || null,
      type_id: mapped.type_id,
      type_code: mapped.type_code,
      symbol_code: mapped.symbol_code,
      utility_domain: raw.utility_domain || mapped.utility_domain || domainDefault,
      status_0: curStatus,
      status_1: Number(raw.status_1 ?? curStatus),
      status_2: Number(raw.status_2 ?? curStatus),
      status_3: Number(raw.status_3 ?? curStatus),
      normal_status_0: normStatus,
      normal_status_1: Number(raw.normal_status_1 ?? normStatus),
      normal_status_2: Number(raw.normal_status_2 ?? normStatus),
      normal_status_3: Number(raw.normal_status_3 ?? normStatus),
      monitoring_status_id: raw.hold_tag === true ? 3 : Number(raw.monitoring_status_id ?? 1),
      lat: geom.lat,
      lng: geom.lng,
      props: {
        ...(raw.props && typeof raw.props === 'object' ? raw.props : {}),
        sw_class: swClass || undefined,
        branch: raw.branch || (isTie ? 'tie_east_west' : i === 0 ? 'root' : 'east'),
      },
    });
  }

  return {
    ok: true,
    normalized: {
      view: {
        code: viewCode,
        name: viewName,
        view_kind: String(payload.view_kind || 'single_line'),
        utility_domain: domainDefault,
        source_system: String(payload.source_system || 'GE_Smallworld_Oracle'),
      },
      equipments,
      edges: Array.isArray(payload.edges) ? payload.edges : [],
    },
  };
}

/**
 * Valida evento de telemetria SCADA / DNP3 / ICCP / IEC 61850 / BOT (Etapa 5 - E5.2).
 *
 * @param {object} body
 * @returns {{ ok: boolean, status?: number, error?: string, event?: object }}
 */
function validateScadaTelemetryEvent(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Body must be a JSON object' };
  }
  const equipmentCode = body.equipment_code ? String(body.equipment_code).trim() : null;
  const equipmentId = body.equipment_id != null ? Number(body.equipment_id) : null;

  if (!equipmentCode && (!Number.isInteger(equipmentId) || equipmentId < 1)) {
    return {
      ok: false,
      status: 400,
      error: 'Either equipment_code or positive integer equipment_id is required',
    };
  }

  const checkPhase = (val) => val === undefined || val === 1 || val === 2 || val === 3;
  if (
    !checkPhase(body.status_0) ||
    !checkPhase(body.status_1) ||
    !checkPhase(body.status_2) ||
    !checkPhase(body.status_3)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'status_0..3 must be 1 (closed/connected), 2 (open/disconnected), or 3 (predicted)',
    };
  }

  return {
    ok: true,
    event: {
      equipment_code: equipmentCode,
      equipment_id: equipmentId,
      source_protocol: String(body.source_protocol || 'SCADA_DNP3_ICCP').trim(),
      status_0: body.status_0 != null ? Number(body.status_0) : undefined,
      status_1: body.status_1 != null ? Number(body.status_1) : undefined,
      status_2: body.status_2 != null ? Number(body.status_2) : undefined,
      status_3: body.status_3 != null ? Number(body.status_3) : undefined,
      hold_tag: typeof body.hold_tag === 'boolean' ? body.hold_tag : undefined,
      active_power_kw: body.active_power_kw != null ? Number(body.active_power_kw) : undefined,
      reactive_power_kvar:
        body.reactive_power_kvar != null ? Number(body.reactive_power_kvar) : undefined,
      telemetry_metrics:
        body.telemetry_metrics && typeof body.telemetry_metrics === 'object'
          ? body.telemetry_metrics
          : {},
    },
  };
}

module.exports = {
  SMALLWORLD_CLASS_MAP,
  extractGeometryFromLegacyRecord,
  normalizeExternalNetworkPayload,
  validateScadaTelemetryEvent,
};

