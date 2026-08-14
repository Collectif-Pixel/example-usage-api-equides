import { Graphe } from './graphe.js'

const BASE = 'https://api-equides.org'
const DELAI = 150
const SUGGESTIONS = 8

const champ = document.querySelector('#recherche')
const liste = document.querySelector('#suggestions')
const message = document.querySelector('#message')
const fiche = document.querySelector('#fiche')
const accueil = document.querySelector('#accueil')
const couverture = document.querySelector('#couverture')
const journal = document.querySelector('#appels')
const ascendance = document.querySelector('#ascendance')
const descendance = document.querySelector('#descendance')
const produits = document.querySelector('#produits')

const BUDGET_DESCENDANCE = 40

let resultats = []
let choisi = -1
let minuteur
let enCours
let courant

const graphe = new Graphe(document.querySelector('#toile'), {
  onSelection: (id) => id !== courant && ouvrir(id),
})

async function appeler(chemin, signal) {
  const debut = performance.now()
  const reponse = await fetch(BASE + chemin, { signal })
  const corps = await reponse.json()
  journaliser(chemin, reponse.status, Math.round(performance.now() - debut))

  if (!reponse.ok) {
    const probleme = new Error(corps.detail || corps.title || reponse.statusText)
    probleme.indice = corps.indice
    throw probleme
  }
  return corps
}

function journaliser(chemin, statut, duree) {
  const li = document.createElement('li')
  li.innerHTML = `
    <span class="statut" ${statut >= 400 ? 'data-echec' : ''}>${statut}</span>
    <span class="chemin"></span>
    <span class="duree">${duree} ms</span>`
  li.querySelector('.chemin').textContent = decodeURIComponent(chemin)

  journal.querySelector('.vide')?.remove()
  journal.prepend(li)
  while (journal.children.length > 10) journal.lastElementChild.remove()
}

function afficher(texte, erreur = false) {
  message.textContent = texte
  message.toggleAttribute('data-erreur', erreur)
}

function surligner(nom, requete) {
  const mots = requete
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

  const fragment = document.createElement('span')
  fragment.className = 'nom'
  if (!mots.length) {
    fragment.textContent = nom
    return fragment
  }

  const motif = new RegExp(`(${mots.join('|')})`, 'gi')
  let position = 0
  for (const trouve of nom.matchAll(motif)) {
    fragment.append(nom.slice(position, trouve.index))
    const marque = document.createElement('mark')
    marque.textContent = trouve[0]
    fragment.append(marque)
    position = trouve.index + trouve[0].length
  }
  fragment.append(nom.slice(position))
  return fragment
}

function rendreSuggestions(requete) {
  liste.replaceChildren()
  champ.setAttribute('aria-expanded', String(resultats.length > 0))

  resultats.forEach((r, i) => {
    const item = document.createElement('li')
    item.id = `suggestion-${i}`
    item.role = 'option'
    item.setAttribute('aria-selected', String(i === choisi))

    const meta = document.createElement('span')
    meta.className = 'meta'
    meta.textContent = [r.race, r.sexe, r.annee_naissance].filter(Boolean).join(' · ')

    item.append(surligner(r.nom, requete), meta)
    item.addEventListener('mousedown', (e) => {
      e.preventDefault()
      selectionner(i)
    })
    liste.append(item)
  })

  champ.setAttribute('aria-activedescendant', choisi >= 0 ? `suggestion-${choisi}` : '')
}

async function chercher(q) {
  if (q.trim().length < 2) {
    resultats = []
    choisi = -1
    rendreSuggestions(q)
    return
  }

  try {
    const { resultats: trouves } = await appeler(
      `/v1/search?q=${encodeURIComponent(q)}&limite=${SUGGESTIONS}`
    )
    resultats = trouves
    choisi = trouves.length ? 0 : -1
    rendreSuggestions(q)
    afficher(trouves.length ? '' : `Aucun équidé nommé « ${q} ».`)
  } catch (erreur) {
    if (erreur.name === 'AbortError') return
    resultats = []
    rendreSuggestions(q)
    afficher([erreur.message, erreur.indice].filter(Boolean).join(' — '), true)
  }
}

function etiquette(texte, classe = '') {
  const span = document.createElement('span')
  span.className = `etiquette ${classe}`.trim()
  span.textContent = texte
  return span
}

function lienParent(role, parent) {
  const li = document.createElement('li')

  const etiq = document.createElement('span')
  etiq.className = 'role'
  etiq.textContent = role

  const corps = document.createElement(parent.fiche_disponible ? 'button' : 'span')
  corps.className = 'parent'
  corps.textContent = parent.nom
  if (parent.fiche_disponible) {
    corps.type = 'button'
    corps.addEventListener('click', () => ouvrir(parent.id))
  } else {
    corps.title = 'fiche absente du jeu de données'
  }

  const detail = document.createElement('span')
  detail.className = 'detail'
  detail.textContent = [parent.race, parent.pays, parent.alias]
    .filter(Boolean)
    .concat(parent.fiche_disponible ? [] : ['fiche absente'])
    .join(' · ')

  li.append(etiq, corps, detail)
  return li
}

function rendrePerformances(performances) {
  const bloc = document.querySelector('#bloc-performances')
  const cible = document.querySelector('#performances')
  cible.replaceChildren()
  bloc.hidden = !performances?.length
  if (bloc.hidden) return

  for (const p of performances) {
    const groupe = document.createElement('article')
    groupe.className = 'discipline'

    const titre = document.createElement('h3')
    titre.textContent = p.discipline
    const texte = document.createElement('p')
    texte.className = 'texte-source'
    texte.textContent = p.texte
    groupe.append(titre, texte)

    if (p.indices.length) {
      const table = document.createElement('table')
      table.className = 'indices'
      table.innerHTML =
        '<thead><tr><th>Indice</th><th>Valeur</th><th>Coef.</th><th>Année</th></tr></thead>'
      const corps = document.createElement('tbody')
      for (const i of p.indices) {
        const tr = document.createElement('tr')
        for (const valeur of [i.code, i.valeur, i.coefficient ?? '—', i.annee ?? '—']) {
          const td = document.createElement('td')
          td.textContent = String(valeur)
          tr.append(td)
        }
        if (i.appreciation) tr.title = i.appreciation
        corps.append(tr)
      }
      table.append(corps)
      groupe.append(table)
    }
    cible.append(groupe)
  }
}

function rendreFiche(e) {
  document.querySelector('#nom').textContent = e.nom
  document.querySelector('#source').href = e.url

  document
    .querySelector('#etiquettes')
    .replaceChildren(...[e.race, e.sexe, e.robe].filter(Boolean).map((t) => etiquette(t)))

  const attributs = document.querySelector('#attributs')
  attributs.replaceChildren()
  for (const [cle, valeur] of [
    ['Naissance', e.annee_naissance ?? '—'],
    ['Produits', e.nombre_de_descendants],
    ['Identifiant', e.id],
    ['Slug', e.slug],
  ]) {
    const dt = document.createElement('dt')
    dt.textContent = cle
    const dd = document.createElement('dd')
    dd.textContent = String(valeur)
    attributs.append(dt, dd)
  }

  const parents = [
    ['père', e.pere],
    ['mère', e.mere],
    ['père de mère', e.pere_de_mere],
  ].filter(([, p]) => p)

  document.querySelector('#bloc-filiation').hidden = !parents.length && !e.filiation_texte
  document
    .querySelector('#parents')
    .replaceChildren(...parents.map(([role, parent]) => lienParent(role, parent)))
  document.querySelector('#filiation').textContent = e.filiation_texte ?? ''

  rendrePerformances(e.performances)

  document.querySelector('#json').textContent = JSON.stringify(e, null, 2)
  fiche.hidden = false
}

async function descendreDe(id, niveaux, limite, signal) {
  const noeuds = new Map()
  const liens = []
  let frontiere = [id]
  let budget = BUDGET_DESCENDANCE
  let appels = 0
  let total = 0

  for (let niveau = 1; niveau <= niveaux && frontiere.length && budget > 0; niveau++) {
    const lot = frontiere.slice(0, budget)
    budget -= lot.length
    appels += lot.length

    const reponses = await Promise.all(
      lot.map((parent) =>
        appeler(`/v1/equides/${parent}/descendance?limite=${limite}`, signal).catch((e) => {
          if (e.name === 'AbortError') throw e
          return null
        })
      )
    )

    const suivante = []
    reponses.forEach((reponse, i) => {
      if (!reponse) return
      if (niveau === 1) total = reponse.total
      for (const produit of reponse.donnees) {
        if (!noeuds.has(produit.id)) {
          noeuds.set(produit.id, {
            id: produit.id,
            nom: produit.nom,
            sexe: produit.sexe,
            generation: -niveau,
            role: 'produit',
          })
          suivante.push(produit.id)
        }
        liens.push({ de: lot[i], vers: produit.id })
      }
    })
    frontiere = suivante
  }

  return { noeuds: [...noeuds.values()], liens, appels, total, tronque: frontiere.length > 0 }
}

function construire(centre, pedigree, produits) {
  const noeuds = new Map()
  const liens = []

  const poser = (n, generation, role) => {
    if (!n?.id || noeuds.has(n.id)) return
    noeuds.set(n.id, { id: n.id, nom: n.nom, generation, role, sexe: n.sexe })
  }

  poser({ id: centre.id, nom: centre.nom, sexe: centre.sexe }, 0, 'centre')

  const remonter = (noeud, generation) => {
    for (const role of ['pere', 'mere']) {
      const parent = noeud[role]
      if (!parent) continue
      poser(parent, generation + 1, role)
      liens.push({ de: parent.id, vers: noeud.id })
      remonter(parent, generation + 1)
    }
  }
  remonter(pedigree.arbre, 0)

  for (const n of produits.noeuds) poser(n, n.generation, n.role)
  liens.push(...produits.liens)

  return { noeuds: [...noeuds.values()], liens }
}

async function ouvrir(id) {
  courant = id
  accueil.hidden = true
  afficher('Chargement…')

  enCours?.abort()
  enCours = new AbortController()
  const { signal } = enCours

  try {
    const [equide, pedigree, issus] = await Promise.all([
      appeler(`/v1/equides/${id}`, signal),
      appeler(`/v1/equides/${id}/pedigree?generations=${ascendance.value}`, signal),
      descendreDe(id, Number(descendance.value), produits.value, signal),
    ])

    rendreFiche(equide)
    champ.value = equide.nom

    const { noeuds, liens } = construire(equide, pedigree, issus)
    graphe.definir(noeuds, liens, id)

    const nonAffiches = issus.total - issus.noeuds.filter((n) => n.generation === -1).length
    couverture.textContent =
      `Ascendance : ${pedigree.noeuds - 1} ancêtres sur ${pedigree.noeuds_theoriques - 1} possibles, ` +
      `${ascendance.value} générations, une seule requête. ` +
      `Descendance : ${issus.noeuds.length} sur ${descendance.value} génération${descendance.value > 1 ? 's' : ''}, ` +
      `${issus.appels} requête${issus.appels > 1 ? 's' : ''}` +
      (nonAffiches > 0 ? `, ${nonAffiches} produits directs non affichés` : '') +
      (issus.tronque ? ', exploration bornée' : '') +
      '.'
    afficher('')
  } catch (erreur) {
    if (erreur.name === 'AbortError') return
    afficher([erreur.message, erreur.indice].filter(Boolean).join(' — '), true)
  }
}

function selectionner(i) {
  const choix = resultats[i]
  if (!choix) return
  resultats = []
  choisi = -1
  rendreSuggestions('')
  champ.blur()
  ouvrir(choix.id)
}

champ.addEventListener('input', () => {
  clearTimeout(minuteur)
  minuteur = setTimeout(() => chercher(champ.value), DELAI)
})

champ.addEventListener('keydown', (evenement) => {
  if (!resultats.length) return

  if (evenement.key === 'ArrowDown' || evenement.key === 'ArrowUp') {
    evenement.preventDefault()
    const pas = evenement.key === 'ArrowDown' ? 1 : -1
    choisi = (choisi + pas + resultats.length) % resultats.length
    rendreSuggestions(champ.value)
    liste.children[choisi]?.scrollIntoView({ block: 'nearest' })
  } else if (evenement.key === 'Enter') {
    evenement.preventDefault()
    selectionner(choisi)
  } else if (evenement.key === 'Escape') {
    resultats = []
    choisi = -1
    rendreSuggestions('')
  }
})

champ.addEventListener('blur', () => {
  setTimeout(() => {
    resultats = []
    rendreSuggestions('')
  }, 120)
})

for (const reglage of [ascendance, descendance, produits]) {
  reglage.addEventListener('change', () => courant && ouvrir(courant))
}

document.querySelector('#recentrer').addEventListener('click', () => graphe.ajuster())

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== champ) {
    e.preventDefault()
    champ.focus()
    champ.select()
  }
})
