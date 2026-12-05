/* profiles.js: role-based profiles + multi-instance merge (NIS-090). */
/* Classic script (SPEC 2.5): exposes window.NIS2.profiles, no fetch, no ES modules. */
/* All user-visible text is rendered with textContent only (NFR-6). */
(function (root) {
  "use strict";

  var NIS2 = root.NIS2 || (root.NIS2 = {});

  var MERGE_STRATEGIES = ["weakest-link", "mean"];
  var DEFAULT_MERGE_STRATEGY = "weakest-link";
  // Per-instance note contribution cap on merge so multi-team estates cannot
  // bloat exports toward the 2 MB import limit. Longer notes are truncated
  // with a marker (prototype spec section 5.4).
  var NOTE_PER_INSTANCE_MAX = 280;
  var TRUNCATION_MARKER = "… (truncated)";

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function normalizeStrategy(value) {
    return value === "mean" ? "mean" : "weakest-link";
  }

  function truncateNote(text) {
    var s = typeof text === "string" ? text : "";
    if (s.length <= NOTE_PER_INSTANCE_MAX) {
      return s;
    }
    var cut = s.slice(0, NOTE_PER_INSTANCE_MAX);
    var lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > NOTE_PER_INSTANCE_MAX * 0.6) {
      cut = cut.slice(0, lastSpace);
    }
    return cut.replace(/[\s.,;:]+$/, "") + TRUNCATION_MARKER;
  }

  function getProfiles(bank) {
    if (!bank || !Array.isArray(bank.profiles)) {
      return [];
    }
    return bank.profiles;
  }

  function getProfileById(bank, profileId) {
    var profiles = getProfiles(bank);
    for (var i = 0; i < profiles.length; i++) {
      if (profiles[i] && profiles[i].id === profileId) {
        return profiles[i];
      }
    }
    return null;
  }

  function allQuestionIds(bank) {
    var out = [];
    var domains = (bank && Array.isArray(bank.domains)) ? bank.domains : [];
    for (var d = 0; d < domains.length; d++) {
      var questions = (domains[d] && Array.isArray(domains[d].questions)) ? domains[d].questions : [];
      for (var i = 0; i < questions.length; i++) {
        if (questions[i] && typeof questions[i].id === "string") {
          out.push(questions[i].id);
        }
      }
    }
    return out;
  }

  function tagsOfQuestion(bank, questionId) {
    var domains = (bank && Array.isArray(bank.domains)) ? bank.domains : [];
    for (var d = 0; d < domains.length; d++) {
      var questions = (domains[d] && Array.isArray(domains[d].questions)) ? domains[d].questions : [];
      for (var i = 0; i < questions.length; i++) {
        if (questions[i] && questions[i].id === questionId) {
          if (Array.isArray(questions[i].tags)) {
            return questions[i].tags.slice();
          }
          return [];
        }
      }
    }
    return [];
  }

  // Questions in scope for a profile id. "all"/"merged"/null/"" means the
  // full bank. Unknown ids yield [] (never throws).
  function questionsForProfile(bank, profileId) {
    if (!profileId || profileId === "all" || profileId === "merged" || profileId === "full") {
      return allQuestionIds(bank);
    }
    var profile = getProfileById(bank, profileId);
    if (!profile || !Array.isArray(profile.questionIds)) {
      return [];
    }
    return profile.questionIds.slice();
  }

  // Ad-hoc workshop filter: union of questions carrying any of the given tags.
  function questionsForTags(bank, tags) {
    if (!Array.isArray(tags) || tags.length === 0) {
      return allQuestionIds(bank);
    }
    var wanted = {};
    for (var t = 0; t < tags.length; t++) {
      if (typeof tags[t] === "string" && tags[t]) {
        wanted[tags[t]] = true;
      }
    }
    var out = [];
    var ids = allQuestionIds(bank);
    for (var i = 0; i < ids.length; i++) {
      var tagsOf = tagsOfQuestion(bank, ids[i]);
      for (var j = 0; j < tagsOf.length; j++) {
        if (wanted[tagsOf[j]]) {
          out.push(ids[i]);
          break;
        }
      }
    }
    return out;
  }

  // Normalise one per-instance answer. Unknown ("Don't know") is preserved
  // here; it is stripped only when building the merged top-level responses
  // (1.2.0 consumers must never see unknown:true, SPEC 5.3).
  function normalizeInstanceEntry(entry) {
    if (typeof entry === "number" && entry >= 0 && entry <= 4 && Math.floor(entry) === entry) {
      return { score: entry, notes: "", na: false, naJustification: "", unknown: false };
    }
    if (!isPlainObject(entry)) {
      return { score: null, notes: "", na: false, naJustification: "", unknown: false };
    }
    var score = entry.score;
    if (typeof score !== "number" || score < 0 || score > 4 || Math.floor(score) !== score) {
      score = null;
    }
    return {
      score: score,
      notes: typeof entry.notes === "string" ? entry.notes : "",
      na: entry.na === true,
      naJustification: typeof entry.naJustification === "string" ? entry.naJustification : "",
      unknown: entry.unknown === true
    };
  }

  function hasInstanceData(entry) {
    if (!isPlainObject(entry)) {
      return typeof entry === "number";
    }
    return Object.prototype.hasOwnProperty.call(entry, "score") ||
      Object.prototype.hasOwnProperty.call(entry, "notes") ||
      Object.prototype.hasOwnProperty.call(entry, "na") ||
      Object.prototype.hasOwnProperty.call(entry, "naJustification") ||
      Object.prototype.hasOwnProperty.call(entry, "unknown");
  }

  // Merge per-instance buckets into one organisation-wide response map.
  // Rules (prototype spec 5.4): weakest-link min (default) or mean (rounded
  // to an integer for the 1.2.0-compatible top-level contract); N/A only
  // when every answering instance marked N/A; unknown resolves when any
  // numeric answer exists, otherwise the question stays in unknownIds and is
  // omitted from merged top-level responses.
  // Returns { merged, unknownIds, divergences } where divergences maps
  // questionId -> { min, max, count, perInstance: [{instanceId, name, score}] }.
  function mergeInstances(instances, strategy) {
    var mode = normalizeStrategy(strategy);
    var list = Array.isArray(instances) ? instances : [];
    var byQuestion = {};
    for (var k = 0; k < list.length; k++) {
      var inst = list[k] || {};
      var responses = isPlainObject(inst.responses) ? inst.responses : {};
      var label = typeof inst.name === "string" && inst.name ? inst.name : (inst.instanceId || ("instance-" + k));
      for (var qid in responses) {
        if (!Object.prototype.hasOwnProperty.call(responses, qid)) {
          continue;
        }
        if (!hasInstanceData(responses[qid])) {
          continue;
        }
        if (!byQuestion[qid]) {
          byQuestion[qid] = [];
        }
        byQuestion[qid].push({
          instanceId: inst.instanceId || "",
          name: label,
          entry: normalizeInstanceEntry(responses[qid])
        });
      }
    }
    var merged = {};
    var unknownIds = [];
    var divergences = {};
    for (var q in byQuestion) {
      if (!Object.prototype.hasOwnProperty.call(byQuestion, q)) {
        continue;
      }
      var answers = byQuestion[q];
      var numerics = [];
      var naCount = 0;
      var unknownCount = 0;
      for (var a = 0; a < answers.length; a++) {
        var e = answers[a].entry;
        if (e.unknown === true && e.na !== true && e.score === null) {
          unknownCount++;
        } else if (e.na === true) {
          naCount++;
        } else if (typeof e.score === "number") {
          numerics.push({ score: e.score, name: answers[a].name, instanceId: answers[a].instanceId, entry: e });
        }
      }
      if (numerics.length > 0) {
        var scores = numerics.map(function (n) { return n.score; });
        var value = mode === "mean"
          ? Math.round(scores.reduce(function (s, v) { return s + v; }, 0) / scores.length)
          : Math.min.apply(null, scores);
        if (value < 0) { value = 0; }
        if (value > 4) { value = 4; }
        var parts = [];
        for (var p = 0; p < answers.length; p++) {
          var pe = answers[p].entry;
          var note = typeof pe.notes === "string" ? pe.notes.replace(/^\s+|\s+$/g, "") : "";
          if (!note) {
            continue;
          }
          parts.push("[" + answers[p].name + "] " + truncateNote(note));
        }
        var out = { score: value };
        if (parts.length > 0) {
          out.notes = parts.join(" ");
        }
        var allNaJust = [];
        for (var n2 = 0; n2 < answers.length; n2++) {
          if (answers[n2].entry.na === true && answers[n2].entry.naJustification) {
            allNaJust.push("[" + answers[n2].name + "] " + answers[n2].entry.naJustification);
          }
        }
        if (allNaJust.length > 0 && numerics.length !== answers.length) {
          out.notes = ((out.notes ? out.notes + " " : "") + allNaJust.join(" ")).replace(/^\s+|\s+$/g, "");
        }
        merged[q] = out;
        var min = Math.min.apply(null, scores);
        var max = Math.max.apply(null, scores);
        if (min !== max) {
          divergences[q] = {
            min: min,
            max: max,
            count: numerics.length,
            perInstance: numerics.map(function (n) {
              return { instanceId: n.instanceId, name: n.name, score: n.score };
            })
          };
        }
        continue;
      }
      if (naCount > 0 && naCount === answers.length) {
        var just = "";
        for (var j = 0; j < answers.length; j++) {
          if (answers[j].entry.naJustification) {
            just = answers[j].entry.naJustification;
            break;
          }
        }
        var naNotes = [];
        for (var m = 0; m < answers.length; m++) {
          var mn = typeof answers[m].entry.notes === "string" ? answers[m].entry.notes.replace(/^\s+|\s+$/g, "") : "";
          if (mn) {
            naNotes.push("[" + answers[m].name + "] " + truncateNote(mn));
          }
        }
        var naOut = { score: null, na: true };
        if (just) {
          naOut.naJustification = just;
        }
        if (naNotes.length > 0) {
          naOut.notes = naNotes.join(" ");
        }
        merged[q] = naOut;
        continue;
      }
      // No numeric answer: needs follow-up. Omitted from merged top-level.
      unknownIds.push(q);
    }
    unknownIds.sort();
    return { merged: merged, unknownIds: unknownIds, divergences: divergences };
  }

  // Strict instanceId-matched import merge: update the matching instance or
  // append a new one without wiping other teams' work. Never throws; returns
  // the new array (inputs untouched).
  function mergeImportedInstance(currentInstances, importedInstance) {
    var current = Array.isArray(currentInstances) ? currentInstances.slice() : [];
    if (!isPlainObject(importedInstance) || typeof importedInstance.instanceId !== "string" || !importedInstance.instanceId) {
      return current;
    }
    var idx = -1;
    for (var i = 0; i < current.length; i++) {
      if (current[i] && current[i].instanceId === importedInstance.instanceId) {
        idx = i;
        break;
      }
    }
    var copy = {
      instanceId: importedInstance.instanceId,
      profileId: typeof importedInstance.profileId === "string" ? importedInstance.profileId : "",
      name: typeof importedInstance.name === "string" ? importedInstance.name : importedInstance.instanceId,
      responses: isPlainObject(importedInstance.responses) ? JSON.parse(JSON.stringify(importedInstance.responses)) : {}
    };
    if (typeof importedInstance.updatedAt === "string") {
      copy.updatedAt = importedInstance.updatedAt;
    }
    if (idx === -1) {
      current.push(copy);
    } else {
      current[idx] = copy;
    }
    return current;
  }

  function setText(el, text) {
    el.textContent = text == null ? "" : String(text);
  }

  function makeEl(doc, tag, className) {
    var el = doc.createElement(tag);
    if (className) {
      el.setAttribute("class", className);
    }
    return el;
  }

  // Tab 1 #profile-controls (prototype spec section 7): profile/instance
  // selector, "+ Add team instance", multi-tag checkboxes and a read-only
  // Merged guard with an "Answer as…" picker. All labels via textContent.
  // Options: { bank, instances, activeProfileId, activeInstanceId, activeTags,
  // doc, onChange }. Returns { element } or null. Never throws.
  function renderProfileControls(host, options) {
    if (!host) {
      return null;
    }
    var opts = isPlainObject(options) ? options : {};
    var doc = opts.doc || host.ownerDocument || (typeof document !== "undefined" ? document : null);
    if (!doc || typeof doc.createElement !== "function") {
      return null;
    }
    var bank = opts.bank || null;
    var profiles = getProfiles(bank);
    var instances = Array.isArray(opts.instances) ? opts.instances : [];
    function emit(change) {
      if (typeof opts.onChange === "function") {
        try {
          opts.onChange(change || {});
        } catch (err) {
          // Host state update is best-effort; controls already reflect input.
        }
      }
    }
    while (host.firstChild) {
      host.removeChild(host.firstChild);
    }
    var wrap = makeEl(doc, "div", "nis2-profile-controls");
    var heading = doc.createElement("h3");
    setText(heading, "Team profile view");
    wrap.appendChild(heading);
    var hint = makeEl(doc, "p", "nis2-profile-hint");
    setText(hint, "Filter questions by team. Merged view is read-only; pick a team instance to answer.");
    wrap.appendChild(hint);

    var viewRow = makeEl(doc, "div", "nis2-profile-row");
    var viewLabel = doc.createElement("label");
    viewLabel.setAttribute("for", "nis2-profile-view");
    setText(viewLabel, "Active view");
    viewRow.appendChild(viewLabel);
    var viewSelect = doc.createElement("select");
    viewSelect.setAttribute("id", "nis2-profile-view");
    function addOption(value, label) {
      var opt = doc.createElement("option");
      opt.setAttribute("value", value);
      setText(opt, label);
      viewSelect.appendChild(opt);
      return opt;
    }
    addOption("merged", "Merged organisation view (read-only)");
    addOption("all", "Full assessment (all 53)");
    for (var i = 0; i < profiles.length; i++) {
      addOption(profiles[i].id, profiles[i].label + " (" + profiles[i].questionIds.length + ")");
    }
    for (var k = 0; k < instances.length; k++) {
      var inst = instances[k] || {};
      if (inst.instanceId) {
        addOption("instance:" + inst.instanceId, (inst.name || inst.instanceId) + " — team answers");
      }
    }
    var initialView = typeof opts.activeProfileId === "string" && opts.activeProfileId ? opts.activeProfileId : "merged";
    if (typeof opts.activeInstanceId === "string" && opts.activeInstanceId) {
      initialView = "instance:" + opts.activeInstanceId;
    }
    try {
      viewSelect.value = initialView;
    } catch (err) {
      // Ignore when unsupported.
    }
    viewSelect.setAttribute("value", initialView);
    if (typeof viewSelect.addEventListener === "function") {
      viewSelect.addEventListener("change", function () {
        var v = "";
        try {
          v = typeof viewSelect.value === "string" ? viewSelect.value : viewSelect.getAttribute("value");
        } catch (err2) {
          v = "";
        }
        try {
          viewSelect.setAttribute("value", v);
        } catch (err3) {
          // Ignore.
        }
        if (v.indexOf("instance:") === 0) {
          emit({ activeInstanceId: v.slice("instance:".length), activeProfileId: null });
        } else {
          emit({ activeProfileId: v, activeInstanceId: null });
        }
      });
    }
    viewRow.appendChild(viewSelect);
    wrap.appendChild(viewRow);

    var addRow = makeEl(doc, "div", "nis2-profile-row");
    var addLabel = doc.createElement("label");
    addLabel.setAttribute("for", "nis2-profile-template");
    setText(addLabel, "Add team instance");
    addRow.appendChild(addLabel);
    var templateSelect = doc.createElement("select");
    templateSelect.setAttribute("id", "nis2-profile-template");
    for (var t = 0; t < profiles.length; t++) {
      var to = doc.createElement("option");
      to.setAttribute("value", profiles[t].id);
      setText(to, profiles[t].label);
      templateSelect.appendChild(to);
    }
    addRow.appendChild(templateSelect);
    var nameInput = doc.createElement("input");
    nameInput.setAttribute("type", "text");
    nameInput.setAttribute("id", "nis2-profile-name");
    nameInput.setAttribute("placeholder", "Team name, e.g. Billing App Team");
    try {
      nameInput.value = "";
    } catch (errN) {
      // Ignore.
    }
    addRow.appendChild(nameInput);
    var addButton = doc.createElement("button");
    addButton.setAttribute("type", "button");
    addButton.setAttribute("id", "nis2-profile-add");
    setText(addButton, "+ Add team instance");
    if (typeof addButton.addEventListener === "function") {
      addButton.addEventListener("click", function () {
        var template = "";
        var teamName = "";
        try {
          template = typeof templateSelect.value === "string" ? templateSelect.value : templateSelect.getAttribute("value");
        } catch (errT) {
          template = "";
        }
        try {
          teamName = typeof nameInput.value === "string" ? nameInput.value : "";
        } catch (errNm) {
          teamName = "";
        }
        emit({ addInstance: { profileId: template, name: teamName } });
      });
    }
    addRow.appendChild(addButton);
    wrap.appendChild(addRow);

    var tagsBox = makeEl(doc, "fieldset", "nis2-profile-tags");
    var tagsLegend = doc.createElement("legend");
    setText(tagsLegend, "Workshop tag filter (optional)");
    tagsBox.appendChild(tagsLegend);
    var activeTags = Array.isArray(opts.activeTags) ? opts.activeTags : [];
    for (var g = 0; g < profiles.length; g++) {
      (function (profile) {
        var label = makeEl(doc, "label", "nis2-tag-option");
        var box = doc.createElement("input");
        box.setAttribute("type", "checkbox");
        box.setAttribute("name", "nis2-tag-" + profile.id);
        box.setAttribute("value", profile.id);
        if (activeTags.indexOf(profile.id) !== -1) {
          box.setAttribute("checked", "checked");
          try {
            box.checked = true;
          } catch (errC) {
            // Attribute carries the state.
          }
        }
        if (typeof box.addEventListener === "function") {
          box.addEventListener("change", function () {
            var checked = false;
            try {
              checked = typeof box.checked === "boolean" ? box.checked : box.getAttribute("checked") === "checked";
            } catch (errR) {
              checked = box.getAttribute("checked") === "checked";
            }
            try {
              if (checked) {
                box.setAttribute("checked", "checked");
              } else if (typeof box.removeAttribute === "function") {
                box.removeAttribute("checked");
              }
            } catch (errS) {
              // Ignore.
            }
            emit({ tagToggled: { tag: profile.id, checked: checked === true } });
          });
        }
        label.appendChild(box);
        var span = makeEl(doc, "span", "nis2-tag-label");
        setText(span, profile.label);
        label.appendChild(span);
        tagsBox.appendChild(label);
      })(profiles[g]);
    }
    wrap.appendChild(tagsBox);

    var guard = makeEl(doc, "p", "nis2-merged-guard");
    guard.setAttribute("id", "nis2-merged-guard");
    var viewingMerged = !opts.activeInstanceId || initialView === "merged" || initialView === "all";
    if (viewingMerged) {
      setText(guard, "Merged view is read-only for scores. To answer, choose “Answer as…” by picking a team instance above.");
    } else {
      setText(guard, "");
    }
    wrap.appendChild(guard);

    host.appendChild(wrap);
    return { element: wrap, viewSelect: viewSelect, addButton: addButton, guard: guard };
  }

  // --- NIS-091 per-instance & Merged views (prototype spec sections 6-8) --
  // View resolution for Tab 2 / Tab 3: Merged organisation view (default)
  // vs. single instance / single profile-template view vs. ad-hoc tag view.
  // Pure and never throws. Input: { instances, mergeStrategy,
  // activeProfileId, activeInstanceId, activeTags, fallbackResponses }.
  // Returns { mode, responses, unknownIds, divergences, inScopeQuestionIds,
  // inScopeDomainIds, instanceCount, instanceLabel, strategy }.
  // - mode "merged": all instances merged (weakest-link default / mean).
  // - mode "single": one team instance (its own responses, no merge).
  // - mode "profile": one profile template (instances of that profile merged).
  // - mode "tags": ad-hoc multi-tag workshop filter over merged responses.
  // - mode "full": no instances (live flat responses).
  function domainsInScope(bank, questionIds) {
    var domains = (bank && Array.isArray(bank.domains)) ? bank.domains : [];
    var wanted = null;
    if (Array.isArray(questionIds)) {
      wanted = {};
      for (var i = 0; i < questionIds.length; i++) {
        if (typeof questionIds[i] === "string" && questionIds[i]) {
          wanted[questionIds[i]] = true;
        }
      }
    }
    var out = [];
    for (var d = 0; d < domains.length; d++) {
      var domain = domains[d] || {};
      var questions = Array.isArray(domain.questions) ? domain.questions : [];
      var hits = 0;
      for (var q = 0; q < questions.length; q++) {
        if (questions[q] && typeof questions[q].id === "string" && (!wanted || wanted[questions[q].id])) {
          hits++;
        }
      }
      if (hits > 0) {
        out.push(domain);
      }
    }
    return out;
  }

  function domainIdsInScope(bank, questionIds) {
    var scoped = domainsInScope(bank, questionIds);
    var out = [];
    for (var i = 0; i < scoped.length; i++) {
      if (scoped[i] && typeof scoped[i].id === "string" && scoped[i].id) {
        out.push(scoped[i].id);
      }
    }
    return out;
  }

  // Partial-chapter coverage for one domain: how many of the profile's
  // questions in this domain are answered (X), out of the profile scope
  // (Y) and the full bank (Z): "X/Y in profile · X/Z overall".
  function domainCoverage(bank, domainId, questionIds, responses) {
    var domains = (bank && Array.isArray(bank.domains)) ? bank.domains : [];
    var domain = null;
    for (var d = 0; d < domains.length; d++) {
      if (domains[d] && domains[d].id === domainId) {
        domain = domains[d];
        break;
      }
    }
    if (!domain) {
      return { answered: 0, inProfile: 0, overall: 0, text: "0/0 in profile · 0/0 overall" };
    }
    var questions = Array.isArray(domain.questions) ? domain.questions : [];
    var wanted = null;
    if (Array.isArray(questionIds)) {
      wanted = {};
      for (var i = 0; i < questionIds.length; i++) {
        if (typeof questionIds[i] === "string" && questionIds[i]) {
          wanted[questionIds[i]] = true;
        }
      }
    }
    var inProfile = 0;
    var answered = 0;
    var resp = responses && typeof responses === "object" ? responses : {};
    for (var q = 0; q < questions.length; q++) {
      var qid = questions[q] && typeof questions[q].id === "string" ? questions[q].id : "";
      if (!qid) {
        continue;
      }
      if (wanted && !wanted[qid]) {
        continue;
      }
      inProfile++;
      var entry = resp[qid];
      var norm = null;
      try {
        norm = normalizeInstanceEntry(entry);
      } catch (errN) {
        norm = null;
      }
      if (norm && ((typeof norm.score === "number") || norm.na === true || norm.unknown === true)) {
        answered++;
      } else if (typeof entry === "number") {
        answered++;
      }
    }
    return {
      answered: answered,
      inProfile: inProfile,
      overall: questions.length,
      text: String(answered) + "/" + String(inProfile) + " in profile · " + String(answered) + "/" + String(questions.length) + " overall"
    };
  }

  function instanceById(instances, instanceId) {
    if (!Array.isArray(instances) || typeof instanceId !== "string" || !instanceId) {
      return null;
    }
    for (var i = 0; i < instances.length; i++) {
      if (instances[i] && instances[i].instanceId === instanceId) {
        return instances[i];
      }
    }
    return null;
  }

  function instanceLabelOf(inst, fallback) {
    if (inst && typeof inst.name === "string" && inst.name.replace(/^\s+|\s+$/g, "")) {
      return inst.name;
    }
    if (inst && typeof inst.instanceId === "string" && inst.instanceId) {
      return inst.instanceId;
    }
    return fallback || "team";
  }

  function profileLabelOf(bank, profileId, fallback) {
    var found = getProfileById(bank, profileId);
    if (found && typeof found.label === "string" && found.label) {
      return found.label;
    }
    return fallback || String(profileId || "profile");
  }

  function resolveView(bank, options) {
    var empty = {
      mode: "full",
      responses: {},
      unknownIds: [],
      divergences: {},
      inScopeQuestionIds: allQuestionIds(bank),
      inScopeDomainIds: domainIdsInScope(bank, null),
      instanceCount: 0,
      instanceLabel: "Full assessment",
      strategy: DEFAULT_MERGE_STRATEGY
    };
    try {
      var opts = isPlainObject(options) ? options : {};
      var strategy = normalizeStrategy(opts.mergeStrategy);
      var instances = Array.isArray(opts.instances) ? opts.instances : [];
      var fallback = isPlainObject(opts.fallbackResponses) ? opts.fallbackResponses : {};
      var tags = Array.isArray(opts.activeTags) ? opts.activeTags : [];
      empty.strategy = strategy;
      if (typeof opts.activeInstanceId === "string" && opts.activeInstanceId) {
        var inst = instanceById(instances, opts.activeInstanceId);
        if (inst) {
          var singleResp = isPlainObject(inst.responses) ? JSON.parse(JSON.stringify(inst.responses)) : {};
          var unknowns = [];
          for (var key in singleResp) {
            if (!Object.prototype.hasOwnProperty.call(singleResp, key)) {
              continue;
            }
            var entry = null;
            try {
              entry = normalizeInstanceEntry(singleResp[key]);
            } catch (errE) {
              entry = null;
            }
            if (entry && entry.unknown === true && entry.na !== true && entry.score === null) {
              unknowns.push(key);
            }
          }
          unknowns.sort();
          var scoped = questionsForProfile(bank, inst.profileId);
          return {
            mode: "single",
            responses: singleResp,
            unknownIds: unknowns,
            divergences: {},
            inScopeQuestionIds: scoped,
            inScopeDomainIds: domainIdsInScope(bank, scoped),
            instanceCount: 1,
            instanceLabel: instanceLabelOf(inst, inst.instanceId),
            strategy: strategy
          };
        }
      }
      if (tags.length > 0) {
        var tagScoped = questionsForTags(bank, tags);
        var mergedForTags = mergeInstances(instances, strategy);
        var tagResponses = instances.length > 0 ? mergedForTags.merged : fallback;
        return {
          mode: "tags",
          responses: tagResponses,
          unknownIds: mergedForTags.unknownIds,
          divergences: mergedForTags.divergences,
          inScopeQuestionIds: tagScoped,
          inScopeDomainIds: domainIdsInScope(bank, tagScoped),
          instanceCount: instances.length,
          instanceLabel: "Workshop filter (" + tags.length + " tags)",
          strategy: strategy
        };
      }
      if (typeof opts.activeProfileId === "string" && opts.activeProfileId &&
          opts.activeProfileId !== "merged" && opts.activeProfileId !== "all" && opts.activeProfileId !== "full") {
        var profScoped = questionsForProfile(bank, opts.activeProfileId);
        var subset = [];
        for (var s = 0; s < instances.length; s++) {
          if (instances[s] && instances[s].profileId === opts.activeProfileId) {
            subset.push(instances[s]);
          }
        }
        if (subset.length > 0) {
          var subMerged = mergeInstances(subset, strategy);
          return {
            mode: "profile",
            responses: subMerged.merged,
            unknownIds: subMerged.unknownIds,
            divergences: subMerged.divergences,
            inScopeQuestionIds: profScoped,
            inScopeDomainIds: domainIdsInScope(bank, profScoped),
            instanceCount: subset.length,
            instanceLabel: profileLabelOf(bank, opts.activeProfileId, opts.activeProfileId),
            strategy: strategy
          };
        }
        return {
          mode: "profile",
          responses: fallback,
          unknownIds: [],
          divergences: {},
          inScopeQuestionIds: profScoped,
          inScopeDomainIds: domainIdsInScope(bank, profScoped),
          instanceCount: 0,
          instanceLabel: profileLabelOf(bank, opts.activeProfileId, opts.activeProfileId),
          strategy: strategy
        };
      }
      if (instances.length > 0) {
        var allMerged = mergeInstances(instances, strategy);
        return {
          mode: "merged",
          responses: allMerged.merged,
          unknownIds: allMerged.unknownIds,
          divergences: allMerged.divergences,
          inScopeQuestionIds: allQuestionIds(bank),
          inScopeDomainIds: domainIdsInScope(bank, null),
          instanceCount: instances.length,
          instanceLabel: "Merged Organisation",
          strategy: strategy
        };
      }
      empty.responses = fallback;
      empty.inScopeQuestionIds = allQuestionIds(bank);
      empty.inScopeDomainIds = domainIdsInScope(bank, null);
      return empty;
    } catch (err) {
      return empty;
    }
  }

  // Mandatory scope + mergeStrategy banner for screen, print/PDF and
  // Markdown reports/playbooks (prototype spec 5.4 + section 7).
  // Examples: "Viewing: Merged Organisation (2 teams, weakest-link) · 53 questions"
  // / "Viewing: Billing App Team — team answers (10 questions) · Merge strategy: weakest-link".
  function scopeBannerText(view, options) {
    try {
      var v = isPlainObject(view) ? view : {};
      var strategy = normalizeStrategy(v.strategy || (isPlainObject(options) ? options.mergeStrategy : null));
      var count = typeof v.instanceCount === "number" ? v.instanceCount : 0;
      var label = typeof v.instanceLabel === "string" && v.instanceLabel ? v.instanceLabel : "Full assessment";
      var mode = typeof v.mode === "string" ? v.mode : "full";
      var scopeSize = Array.isArray(v.inScopeQuestionIds) ? v.inScopeQuestionIds.length : 0;
      var head = "Viewing: " + label;
      if (mode === "merged") {
        head += " (Merged, " + String(count) + (count === 1 ? " team" : " teams") + ")";
      } else if (mode === "single") {
        head += " — team answers";
      } else if (mode === "profile") {
        head += count > 0 ? " (profile view, " + String(count) + (count === 1 ? " team" : " teams") + ")" : " (profile view)";
      } else if (mode === "tags") {
        head += " (workshop filter)";
      } else {
        head += " (Full assessment)";
      }
      head += " · " + String(scopeSize) + " questions";
      head += " · Merge strategy: " + strategy;
      return head;
    } catch (err) {
      return "Viewing: Full assessment · Merge strategy: weakest-link";
    }
  }

  NIS2.profiles = {
    MERGE_STRATEGIES: MERGE_STRATEGIES,
    DEFAULT_MERGE_STRATEGY: DEFAULT_MERGE_STRATEGY,
    NOTE_PER_INSTANCE_MAX: NOTE_PER_INSTANCE_MAX,
    TRUNCATION_MARKER: TRUNCATION_MARKER,
    getProfiles: getProfiles,
    getProfileById: getProfileById,
    allQuestionIds: allQuestionIds,
    tagsOfQuestion: tagsOfQuestion,
    questionsForProfile: questionsForProfile,
    questionsForTags: questionsForTags,
    normalizeInstanceEntry: normalizeInstanceEntry,
    mergeInstances: mergeInstances,
    mergeImportedInstance: mergeImportedInstance,
    normalizeStrategy: normalizeStrategy,
    truncateNote: truncateNote,
    renderProfileControls: renderProfileControls,
    domainsInScope: domainsInScope,
    domainIdsInScope: domainIdsInScope,
    domainCoverage: domainCoverage,
    resolveView: resolveView,
    scopeBannerText: scopeBannerText
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined") {
  module.exports = (typeof window !== "undefined" ? window : globalThis).NIS2;
}
