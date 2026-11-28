// SENTINEL — OPTIONAL, explicitly labelled sample data (sample: true). Fictional, generic examples;
// never presented as real findings. Loaded only when the user asks.
import { todayIso } from './model.js';

const TEXT = {
  en: {
    a: [
      ['Front-desk laptop', 'hardware', 'high', 'Office manager', 'Example record. Shared by reception staff.'],
      ['Accounting software', 'software', 'critical', 'Owner', 'Example record. Contains invoices and payroll.'],
      ['Shared cloud drive', 'cloud', 'high', 'Owner', 'Example record.'],
      ['Office Wi-Fi router', 'network', 'medium', 'IT contractor', 'Example record.'],
    ],
    r: [
      ['Phishing leads to account takeover', 'Staff receive convincing e-mails asking for log-ins.', 4, 4, 'mitigating', 'mitigate', 'Owner', [1, 2]],
      ['Laptop lost or stolen', 'Unencrypted disk would expose customer files.', 2, 4, 'open', 'mitigate', 'Office manager', [0]],
      ['Router firmware out of date', 'Known vulnerabilities on the internet-facing device.', 3, 3, 'open', 'mitigate', 'IT contractor', [3]],
      ['Ransomware on shared drive', 'No offline copy of business documents.', 3, 5, 'open', 'mitigate', 'Owner', [2]],
    ],
    i: [
      ['Suspicious invoice e-mail reported', -6, 'medium', 'resolved', 'An employee reported a fake supplier invoice.', 'Sender blocked, staff reminded.', [], [0]],
      ['Unknown device on Wi-Fi', -1, 'low', 'investigating', 'Router list shows an unrecognised device.', 'Guest network password changed.', [3], [2]],
    ],
    t: [
      ['Enable multi-factor authentication on e-mail', 0, 'in_progress', 7, 'Owner'],
      ['Run a 15-minute phishing awareness session', 0, 'todo', 21, 'Office manager'],
      ['Turn on full-disk encryption', 1, 'todo', -3, 'Office manager'],
      ['Update router firmware', 2, 'done', -10, 'IT contractor'],
      ['Set up weekly offline backup', 3, 'todo', 14, 'Owner'],
    ],
  },
  fr: {
    a: [
      ['Ordinateur portable de l’accueil', 'hardware', 'high', 'Responsable administratif', 'Exemple. Partagé par l’accueil.'],
      ['Logiciel de comptabilité', 'software', 'critical', 'Gérant', 'Exemple. Contient factures et paie.'],
      ['Espace de stockage cloud partagé', 'cloud', 'high', 'Gérant', 'Exemple.'],
      ['Routeur Wi-Fi du bureau', 'network', 'medium', 'Prestataire informatique', 'Exemple.'],
    ],
    r: [
      ['Hameçonnage menant au vol de compte', 'Des e-mails crédibles demandent les identifiants.', 4, 4, 'mitigating', 'mitigate', 'Gérant', [1, 2]],
      ['Perte ou vol du portable', 'Un disque non chiffré exposerait les fichiers clients.', 2, 4, 'open', 'mitigate', 'Responsable administratif', [0]],
      ['Firmware du routeur obsolète', 'Vulnérabilités connues sur un équipement exposé.', 3, 3, 'open', 'mitigate', 'Prestataire informatique', [3]],
      ['Rançongiciel sur l’espace partagé', 'Aucune copie hors ligne des documents.', 3, 5, 'open', 'mitigate', 'Gérant', [2]],
    ],
    i: [
      ['Faux e-mail de facture signalé', -6, 'medium', 'resolved', 'Un salarié a signalé une fausse facture fournisseur.', 'Expéditeur bloqué, rappel à l’équipe.', [], [0]],
      ['Appareil inconnu sur le Wi-Fi', -1, 'low', 'investigating', 'Le routeur liste un appareil non identifié.', 'Mot de passe du réseau invité changé.', [3], [2]],
    ],
    t: [
      ['Activer l’authentification multifacteur sur la messagerie', 0, 'in_progress', 7, 'Gérant'],
      ['Organiser 15 min de sensibilisation à l’hameçonnage', 0, 'todo', 21, 'Responsable administratif'],
      ['Activer le chiffrement complet du disque', 1, 'todo', -3, 'Responsable administratif'],
      ['Mettre à jour le firmware du routeur', 2, 'done', -10, 'Prestataire informatique'],
      ['Mettre en place une sauvegarde hors ligne hebdomadaire', 3, 'todo', 14, 'Gérant'],
    ],
  },
};

function shift(now, days) {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return todayIso(d);
}

export function buildSample(now = new Date(), lang = 'en') {
  const T = TEXT[lang] || TEXT.en;
  const ts = now.toISOString();
  const meta = () => ({ id: crypto.randomUUID(), createdAt: ts, updatedAt: ts, sample: true });
  const assets = T.a.map(([name, type, criticality, owner, notes]) => ({ ...meta(), name, type, criticality, owner, notes }));
  const risks = T.r.map(([title, description, likelihood, impact, status, treatment, owner, a]) => ({
    ...meta(), title, description, likelihood, impact, status, treatment, owner, assetIds: a.map((x) => assets[x].id),
  }));
  const incidents = T.i.map(([title, dd, severity, status, description, actions, a, r]) => ({
    ...meta(), title, occurredOn: shift(now, dd), severity, status, description, actions,
    assetIds: a.map((x) => assets[x].id), riskIds: r.map((x) => risks[x].id),
  }));
  const tasks = T.t.map(([title, r, status, due, owner]) => ({
    ...meta(), title, riskId: risks[r].id, status, dueDate: shift(now, due), owner, notes: '',
  }));
  return { assets, risks, incidents, tasks };
}
