/*
 * CodeLeaf Workspace V1 — storage interface (Local Demo).
 * Backed by browser localStorage, one namespace per synthetic demo profile.
 * Swap this module for a server-side store (per authenticated user) without touching the engine.
 * Not evidence of multi-user isolation or 100-learner readiness.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CLStorage = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NS = 'codeleaf.ws.v1';

  function LocalStore(backend) {
    var mem = {};
    var ls = backend || (function () { try { return window.localStorage; } catch (e) { return null; } })();
    function get(k) { try { return ls ? ls.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } }
    function set(k, v) { try { if (ls) ls.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; } }
    function del(k) { try { if (ls) ls.removeItem(k); else delete mem[k]; } catch (e) { delete mem[k]; } }
    function profileKey(id) {
      if (!/^[a-z0-9-]{4,40}$/.test(id)) throw new Error('invalid profile id');
      return NS + ':p:' + id;
    }
    return {
      kind: 'local-demo',
      listProfiles: function () { try { return JSON.parse(get(NS + ':profiles') || '[]'); } catch (e) { return []; } },
      saveProfiles: function (list) { set(NS + ':profiles', JSON.stringify(list)); },
      activeProfile: function () { return get(NS + ':active'); },
      setActiveProfile: function (id) { if (id) set(NS + ':active', id); else del(NS + ':active'); },
      load: function (id) { var k = profileKey(id); try { return JSON.parse(get(k) || 'null'); } catch (e) { return null; } },
      save: function (id, state) {
        if (!state || state.profile.id !== id) throw new Error('profile mismatch'); // a profile can only write its own namespace
        set(profileKey(id), JSON.stringify(state));
      },
      remove: function (id) { del(profileKey(id)); }
    };
  }

  return { NS: NS, LocalStore: LocalStore };
});
