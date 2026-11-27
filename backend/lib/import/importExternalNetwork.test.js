'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractGeometryFromLegacyRecord,
  normalizeExternalNetworkPayload,
  validateScadaTelemetryEvent,
} = require('./importExternalNetwork');

test('extractGeometryFromLegacyRecord converte Oracle SDO_GEOMETRY 2001 e 2002 para WGS84', () => {
  const pt = extractGeometryFromLegacyRecord({
    sdo_geometry: { sdo_gtype: 2001, sdo_point: { x: -46.6333, y: -23.5505 } },
  });
  assert.equal(pt.lat, -23.5505);
  assert.equal(pt.lng, -46.6333);

  const line = extractGeometryFromLegacyRecord({
    SDO_GEOMETRY: {
      SDO_GTYPE: 2002,
      SDO_ORDINATES: [-46.64, -23.55, -46.63, -23.54],
    },
  });
  assert.equal(line.lat, -23.55);
  assert.equal(line.lng, -46.64);
  assert.equal(line.coordinates.length, 2);
});

test('normalizeExternalNetworkPayload mapeia classes Smallworld Electric Office e flags de contingência', () => {
  const res = normalizeExternalNetworkPayload({
    view_code: 'sw_eo_feeder_01',
    view_name: 'Alimentador Contingência Smallworld EO',
    source_system: 'GE_Smallworld_EO_5',
    equipments: [
      {
        code: 'SW_SE_01',
        label: 'SE Bandeirantes',
        sw_class: 'eo_circuit_source',
        sdo_geometry: { sdo_point: { x: -46.638, y: -23.548 } },
      },
      {
        code: 'SW_RL_10',
        label: 'Religador Tronco RL-10',
        parent_code: 'SW_SE_01',
        sw_class: 'eo_recloser',
        lat: -23.549,
        lng: -46.635,
      },
      {
        code: 'SW_TIE_99',
        label: 'Chave Socorro NA-99',
        parent_code: 'SW_RL_10',
        sw_class: 'eo_tie_switch',
        normal_open: true,
        is_open: true,
      },
    ],
  });

  assert.equal(res.ok, true);
  assert.equal(res.normalized.equipments.length, 3);
  assert.equal(res.normalized.equipments[0].type_code, 'substation');
  assert.equal(res.normalized.equipments[1].type_code, 'recloser');
  assert.equal(res.normalized.equipments[2].type_code, 'tie_switch_no');
  assert.equal(res.normalized.equipments[2].normal_status_0, 2);
  assert.equal(res.normalized.equipments[2].status_0, 2);
});

test('validateScadaTelemetryEvent valida payload DNP3/ICCP e rejeita status inválido', () => {
  const valid = validateScadaTelemetryEvent({
    equipment_code: 'POC_DEMO_RL_Leste_201',
    source_protocol: 'IEC_61850_GOOSE',
    status_0: 2,
    status_1: 1,
    status_2: 2,
    status_3: 1,
    hold_tag: true,
    active_power_kw: 315.4,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.event.hold_tag, true);
  assert.equal(valid.event.status_2, 2);

  const bad = validateScadaTelemetryEvent({
    equipment_code: 'POC_DEMO_RL_Leste_201',
    status_0: 99,
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 400);
});

