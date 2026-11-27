/**
 * TabGis — bridge Leaflet de contingência (CDN offline / DNS).
 * No-op se L.map já existir. Carregar DEPOIS do script CDN e ANTES de leaflet-heat.js.
 */
(function (global) {
  "use strict";
  function installLeafletOfflineBridge() {
  if (typeof window.L !== "undefined" && window.L && window.L.map) return;

  function chain(extra) {
    const o = {
      addTo() {
        return this;
      },
      remove() {
        return this;
      },
      removeFrom() {
        return this;
      },
      on() {
        return this;
      },
      off() {
        return this;
      },
      once() {
        return this;
      },
      setOpacity() {
        return this;
      },
      setParams() {
        return this;
      },
      setStyle() {
        return this;
      },
      setLatLng() {
        return this;
      },
      setLatLngs() {
        return this;
      },
      bindPopup() {
        return this;
      },
      openPopup() {
        return this;
      },
      closePopup() {
        return this;
      },
      bringToFront() {
        return this;
      },
      bringToBack() {
        return this;
      },
      clearLayers() {
        return this;
      },
      addLayer() {
        return this;
      },
      removeLayer() {
        return this;
      },
      eachLayer(fn) {
        if (typeof fn === "function") {
          /* no-op */
        }
        return this;
      },
      getBounds() {
        return window.L.latLngBounds([
          [-25, -49],
          [-22, -44],
        ]);
      },
      getLatLng() {
        return window.L.latLng(0, 0);
      },
      options: {},
      ...extra,
    };
    return o;
  }

  const panes = {};

  const mapApi = {
    options: { zoomAnimation: false },
    _panes: panes,
    _animating: false,
    setView() {
      return this;
    },
    fitBounds() {
      return this;
    },
    flyTo() {
      return this;
    },
    panTo() {
      return this;
    },
    panBy() {
      return this;
    },
    invalidateSize() {
      return this;
    },
    remove() {
      return this;
    },
    on() {
      return this;
    },
    off() {
      return this;
    },
    once() {
      return this;
    },
    whenReady(fn) {
      if (typeof fn === "function") {
        try {
          fn.call(this);
        } catch (err) {
          console.error(err);
        }
      }
      return this;
    },
    addControl() {
      return this;
    },
    removeControl() {
      return this;
    },
    addLayer() {
      return this;
    },
    removeLayer() {
      return this;
    },
    hasLayer() {
      return false;
    },
    eachLayer() {
      return this;
    },
    getZoom() {
      return 12;
    },
    getMinZoom() {
      return 9;
    },
    getMaxZoom() {
      return 20;
    },
    setMinZoom() {
      return this;
    },
    setMaxZoom() {
      return this;
    },
    setZoom() {
      return this;
    },
    getZoomScale() {
      return 1;
    },
    getContainer() {
      const el = document.getElementById("map") || document.body;
      if (!el.querySelector(".leaflet-top.leaflet-left")) {
        const top = document.createElement("div");
        top.className = "leaflet-top leaflet-left";
        const zoom = document.createElement("div");
        zoom.className = "leaflet-control-zoom leaflet-bar leaflet-control";
        top.appendChild(zoom);
        el.appendChild(top);
      }
      if (!el.classList.contains("leaflet-container")) {
        el.classList.add("leaflet-container");
      }
      return el;
    },
    getSize() {
      return { x: 800, y: 600, add(p) { return { x: 800 + (p.x || p[0] || 0), y: 600 + (p.y || p[1] || 0) }; } };
    },
    getBounds() {
      return window.L.latLngBounds([
        [-25, -49],
        [-22, -44],
      ]);
    },
    getCenter() {
      return window.L.latLng(-23.5, -46.6);
    },
    project() {
      return { x: 0, y: 0 };
    },
    unproject() {
      return window.L.latLng(0, 0);
    },
    latLngToContainerPoint() {
      return { x: 0, y: 0 };
    },
    containerPointToLatLng() {
      return window.L.latLng(0, 0);
    },
    containerPointToLayerPoint(p) {
      return { x: (p && p.x) || 0, y: (p && p.y) || 0 };
    },
    layerPointToLatLng() {
      return window.L.latLng(0, 0);
    },
    _getMapPanePos() {
      return { x: 0, y: 0 };
    },
    _getCenterOffset() {
      return {
        x: 0,
        y: 0,
        _multiplyBy() {
          return this;
        },
        subtract() {
          return this;
        },
      };
    },
    getPanes() {
      return { overlayPane: this.createPane("overlayPane"), ...panes };
    },
    createPane(name) {
      if (!panes[name]) {
        panes[name] = document.createElement("div");
      }
      return panes[name];
    },
    getPane(name) {
      return panes[name] || this.createPane(name);
    },
    dragging: { disable() {}, enable() {}, enabled() { return true; } },
    scrollWheelZoom: { disable() {}, enable() {}, enabled() { return true; } },
    doubleClickZoom: { disable() {}, enable() {} },
    boxZoom: { disable() {}, enable() {} },
    keyboard: { disable() {}, enable() {} },
    attributionControl: { setPrefix() { return this; }, addAttribution() { return this; } },
  };

  function tileLayer() {
    return chain({ options: { maxZoom: 19, maxNativeZoom: 19 } });
  }
  tileLayer.wms = function wms() {
    return chain({ options: {} });
  };

  function ClassExtend(props) {
    function C() {
      if (props && typeof props.initialize === "function") {
        props.initialize.apply(this, arguments);
      }
    }
    C.prototype = Object.assign({}, props || {});
    C.extend = ClassExtend;
    return C;
  }

  window.L = {
    Class: { extend: ClassExtend },
    Layer: { extend: ClassExtend },
    setOptions(obj, opts) {
      obj.options = Object.assign({}, obj.options || {}, opts || {});
      return obj.options;
    },
    Bounds: function Bounds(a, b) {
      this.min = a;
      this.max = b;
      this.contains = () => true;
    },
    latLngBounds(a) {
      const sw = Array.isArray(a) ? a[0] : [-25, -49];
      const ne = Array.isArray(a) ? a[1] : [-22, -44];
      return {
        extend() {
          return this;
        },
        isValid() {
          return true;
        },
        getSouthWest() {
          return window.L.latLng(sw[0], sw[1]);
        },
        getNorthEast() {
          return window.L.latLng(ne[0], ne[1]);
        },
        getCenter() {
          return window.L.latLng((sw[0] + ne[0]) / 2, (sw[1] + ne[1]) / 2);
        },
        contains() {
          return true;
        },
        pad() {
          return this;
        },
      };
    },
    latLng(lat, lng) {
      if (Array.isArray(lat)) return { lat: lat[0], lng: lat[1] };
      return { lat, lng };
    },
    point(x, y) {
      const px = Array.isArray(x) ? x[0] : x;
      const py = Array.isArray(x) ? x[1] : y;
      return {
        x: px,
        y: py,
        add(o) {
          const ox = Array.isArray(o) ? o[0] : o.x;
          const oy = Array.isArray(o) ? o[1] : o.y;
          return window.L.point(px + ox, py + oy);
        },
      };
    },
    map() {
      return mapApi;
    },
    tileLayer,
    layerGroup() {
      return chain({});
    },
    featureGroup() {
      return chain({});
    },
    marker() {
      return chain({});
    },
    circleMarker() {
      return chain({});
    },
    circle() {
      return chain({});
    },
    polyline() {
      return chain({});
    },
    polygon() {
      return chain({});
    },
    geoJSON() {
      return chain({});
    },
    divIcon() {
      return {};
    },
    icon() {
      return {};
    },
    DomUtil: {
      create(tag, cls, parent) {
        const el = document.createElement(tag || "div");
        if (cls) el.className = cls;
        if (parent) parent.appendChild(el);
        return el;
      },
      addClass(el, cls) {
        if (el && cls) el.classList.add(...String(cls).split(/\s+/));
      },
      testProp(props) {
        return (props && props[0]) || "transformOrigin";
      },
      setPosition() {},
      setTransform() {},
      getTranslateString() {
        return "translate(0,0)";
      },
      TRANSFORM: "transform",
    },
    DomEvent: {
      on() {},
      off() {},
      stop() {},
      preventDefault() {},
      stopPropagation() {},
      disableClickPropagation() {},
      disableScrollPropagation() {},
    },
    control(opts) {
      return {
        options: opts || {},
        onAdd() {
          return window.L.DomUtil.create("div");
        },
        addTo() {
          return this;
        },
      };
    },
    Control: {
      extend(proto) {
        return function ControlCtor() {
          return Object.assign(
            {
              onAdd() {
                return window.L.DomUtil.create("div");
              },
              addTo() {
                return this;
              },
            },
            proto || {}
          );
        };
      },
    },
    Browser: { ie: false, edge: false, webkit: true, any3d: false },
    Util: {
      extend(dest, src) {
        return Object.assign(dest || {}, src || {});
      },
      stamp(obj) {
        return (obj._leaflet_id = obj._leaflet_id || Math.random());
      },
      requestAnimFrame(fn) {
        return setTimeout(fn, 0);
      },
    },
  };

  window.L.control.zoom = function zoom() {
    return window.L.control();
  };
  window.L.control.attribution = function attribution() {
    return window.L.control();
  };
  window.L.Control.Zoom = window.L.Control.extend({});
}

  if (typeof global.L === "undefined" || !global.L || typeof global.L.map !== "function") {
    installLeafletOfflineBridge();
    try {
      if (typeof console !== "undefined" && console.warn) {
        console.warn("[TabGis] Leaflet CDN ausente — bridge offline activo (mapa limitado; Operação/ESQ OK).");
      }
    } catch (e) {}
  }
  global.TabGisInstallLeafletOfflineBridge = installLeafletOfflineBridge;
})(typeof window !== "undefined" ? window : globalThis);
