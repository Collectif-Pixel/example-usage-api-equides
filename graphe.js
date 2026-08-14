const REPULSION = 5200
const RESSORT = 0.035
const LONGUEUR = 92
const AMORTI = 0.86
const CENTRAGE = 0.012
const BIAIS_X = 150
const VITESSE_MAX = 14

export class Graphe {
  constructor(toile, { onSelection, onSurvol } = {}) {
    this.toile = toile
    this.ctx = toile.getContext('2d')
    this.onSelection = onSelection ?? (() => {})
    this.onSurvol = onSurvol ?? (() => {})

    this.noeuds = new Map()
    this.liens = []
    this.echelle = 1
    this.origine = { x: 0, y: 0 }
    this.alpha = 1
    this.survole = null
    this.actif = null
    this.tire = null
    this.deplace = null

    window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', () => (this.teintes = null))

    this.observateur = new ResizeObserver(() => this.dimensionner())
    this.observateur.observe(toile.parentElement)
    this.dimensionner()
    this.ecouter()
    requestAnimationFrame(() => this.boucle())
  }

  dimensionner() {
    const { width, height } = this.toile.parentElement.getBoundingClientRect()
    const ratio = window.devicePixelRatio || 1
    this.largeur = width
    this.hauteur = height
    this.toile.width = width * ratio
    this.toile.height = height * ratio
    this.toile.style.width = `${width}px`
    this.toile.style.height = `${height}px`
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.alpha = Math.max(this.alpha, 0.3)
  }

  definir(noeuds, liens, centre) {
    const anciens = this.noeuds
    this.noeuds = new Map()

    for (const n of noeuds) {
      const connu = anciens.get(n.id)
      this.noeuds.set(n.id, {
        ...n,
        x: connu?.x ?? this.largeur / 2 + n.generation * BIAIS_X + (Math.random() - 0.5) * 60,
        y: connu?.y ?? this.hauteur / 2 + (Math.random() - 0.5) * 220,
        vx: 0,
        vy: 0,
        degre: 0,
      })
    }

    this.liens = liens.filter((l) => this.noeuds.has(l.de) && this.noeuds.has(l.vers))
    for (const l of this.liens) {
      this.noeuds.get(l.de).degre++
      this.noeuds.get(l.vers).degre++
    }

    this.actif = centre ?? this.actif
    this.alpha = 1
    clearTimeout(this.recadrage)
    this.recadrage = setTimeout(() => this.ajuster(), 700)
  }

  ajuster() {
    if (!this.noeuds.size) return
    const margeX = 104
    const margeY = 62
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const n of this.noeuds.values()) {
      x0 = Math.min(x0, n.x)
      y0 = Math.min(y0, n.y)
      x1 = Math.max(x1, n.x)
      y1 = Math.max(y1, n.y)
    }

    const largeur = Math.max(x1 - x0, 1)
    const hauteur = Math.max(y1 - y0, 1)
    this.echelle = Math.min(
      1.6,
      Math.max(0.32, Math.min((this.largeur - margeX * 2) / largeur, (this.hauteur - margeY * 2) / hauteur))
    )
    this.origine.x = this.largeur / 2 - ((x0 + x1) / 2) * this.echelle
    this.origine.y = this.hauteur / 2 - ((y0 + y1) / 2) * this.echelle
  }

  recentrer() {
    const noeud = this.noeuds.get(this.actif)
    if (!noeud) return
    this.origine.x = this.largeur / 2 - noeud.x * this.echelle
    this.origine.y = this.hauteur / 2 - noeud.y * this.echelle
  }

  versEcran(n) {
    return {
      x: n.x * this.echelle + this.origine.x,
      y: n.y * this.echelle + this.origine.y,
    }
  }

  rayon(n) {
    return (n.id === this.actif ? 9 : 4.5) + Math.min(6, Math.sqrt(n.degre) * 2)
  }

  noeudSous(x, y) {
    for (const n of this.noeuds.values()) {
      const p = this.versEcran(n)
      const r = (this.rayon(n) + 6) * this.echelle
      if ((p.x - x) ** 2 + (p.y - y) ** 2 <= r * r) return n
    }
    return null
  }

  ecouter() {
    const pos = (e) => {
      const r = this.toile.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }

    this.toile.addEventListener('pointerdown', (e) => {
      const { x, y } = pos(e)
      const noeud = this.noeudSous(x, y)
      this.toile.setPointerCapture(e.pointerId)
      if (noeud) {
        this.tire = { noeud, bouge: false }
      } else {
        this.deplace = { x, y, origine: { ...this.origine } }
      }
    })

    this.toile.addEventListener('pointermove', (e) => {
      const { x, y } = pos(e)

      if (this.tire) {
        this.tire.bouge = true
        this.tire.noeud.x = (x - this.origine.x) / this.echelle
        this.tire.noeud.y = (y - this.origine.y) / this.echelle
        this.tire.noeud.vx = 0
        this.tire.noeud.vy = 0
        this.alpha = Math.max(this.alpha, 0.4)
        return
      }

      if (this.deplace) {
        this.origine.x = this.deplace.origine.x + (x - this.deplace.x)
        this.origine.y = this.deplace.origine.y + (y - this.deplace.y)
        return
      }

      const sous = this.noeudSous(x, y)
      if (sous?.id !== this.survole?.id) {
        this.survole = sous
        this.toile.style.cursor = sous ? 'pointer' : 'grab'
        this.onSurvol(sous)
      }
    })

    const relacher = (e) => {
      if (this.tire && !this.tire.bouge) this.onSelection(this.tire.noeud.id)
      this.tire = null
      this.deplace = null
      this.toile.releasePointerCapture?.(e.pointerId)
    }
    this.toile.addEventListener('pointerup', relacher)
    this.toile.addEventListener('pointercancel', relacher)

    this.toile.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const { x, y } = pos(e)
        const facteur = Math.exp(-e.deltaY * 0.0015)
        const nouvelle = Math.min(2.6, Math.max(0.3, this.echelle * facteur))
        const k = nouvelle / this.echelle
        this.origine.x = x - (x - this.origine.x) * k
        this.origine.y = y - (y - this.origine.y) * k
        this.echelle = nouvelle
      },
      { passive: false }
    )
  }

  simuler() {
    const noeuds = [...this.noeuds.values()]

    for (let i = 0; i < noeuds.length; i++) {
      const a = noeuds[i]
      for (let j = i + 1; j < noeuds.length; j++) {
        const b = noeuds[j]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let d2 = dx * dx + dy * dy
        if (d2 < 1) {
          dx = Math.random() - 0.5
          dy = Math.random() - 0.5
          d2 = 1
        }
        const force = REPULSION / d2
        const d = Math.sqrt(d2)
        const fx = (dx / d) * force
        const fy = (dy / d) * force
        a.vx -= fx
        a.vy -= fy
        b.vx += fx
        b.vy += fy
      }
    }

    for (const l of this.liens) {
      const a = this.noeuds.get(l.de)
      const b = this.noeuds.get(l.vers)
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.hypot(dx, dy) || 1
      const force = (d - LONGUEUR) * RESSORT
      const fx = (dx / d) * force
      const fy = (dy / d) * force
      a.vx += fx
      a.vy += fy
      b.vx -= fx
      b.vy -= fy
    }

    const cx = this.largeur / 2
    const cy = this.hauteur / 2
    for (const n of noeuds) {
      n.vx += (cx + n.generation * BIAIS_X - n.x) * CENTRAGE
      n.vy += (cy - n.y) * CENTRAGE * 0.6

      if (this.tire?.noeud === n) continue
      n.vx *= AMORTI
      n.vy *= AMORTI

      const vitesse = Math.hypot(n.vx, n.vy)
      if (vitesse > VITESSE_MAX) {
        n.vx = (n.vx / vitesse) * VITESSE_MAX
        n.vy = (n.vy / vitesse) * VITESSE_MAX
      }

      n.x += n.vx * this.alpha
      n.y += n.vy * this.alpha
    }

    this.alpha = Math.max(0, this.alpha - 0.004)
  }

  couleurs() {
    if (this.teintes) return this.teintes
    const style = getComputedStyle(document.documentElement)
    this.teintes = {
      trait: style.getPropertyValue('--graphe-trait').trim(),
      texte: style.getPropertyValue('--texte-doux').trim(),
      texteFort: style.getPropertyValue('--texte').trim(),
      male: style.getPropertyValue('--pere').trim(),
      femelle: style.getPropertyValue('--mere').trim(),
      inconnu: style.getPropertyValue('--inconnu').trim(),
      centre: style.getPropertyValue('--accent').trim(),
      fond: style.getPropertyValue('--graphe-fond').trim(),
    }
    return this.teintes
  }

  dessiner() {
    const { ctx } = this
    const c = this.couleurs()
    ctx.clearRect(0, 0, this.largeur, this.hauteur)

    const voisins = new Set()
    if (this.survole) {
      voisins.add(this.survole.id)
      for (const l of this.liens) {
        if (l.de === this.survole.id) voisins.add(l.vers)
        if (l.vers === this.survole.id) voisins.add(l.de)
      }
    }

    for (const l of this.liens) {
      const a = this.versEcran(this.noeuds.get(l.de))
      const b = this.versEcran(this.noeuds.get(l.vers))
      const proche = !this.survole || (voisins.has(l.de) && voisins.has(l.vers))
      ctx.globalAlpha = proche ? 0.55 : 0.12
      ctx.strokeStyle = c.trait
      ctx.lineWidth = proche ? 1.4 : 1
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }

    ctx.globalAlpha = 1
    for (const n of this.noeuds.values()) {
      const p = this.versEcran(n)
      const r = this.rayon(n) * this.echelle
      const attenue = this.survole && !voisins.has(n.id)

      const teinte =
        n.id === this.actif
          ? c.centre
          : n.sexe === 'Femelle'
            ? c.femelle
            : n.sexe === 'Male' || n.sexe === 'Hongre'
              ? c.male
              : c.inconnu

      ctx.globalAlpha = attenue ? 0.25 : 1
      ctx.beginPath()
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2)

      if (n.role === 'produit') {
        ctx.fillStyle = c.fond
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = teinte
        ctx.stroke()
      } else {
        ctx.fillStyle = teinte
        ctx.fill()
      }

      if (n.id === this.actif) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2)
        ctx.fillStyle = c.centre
        ctx.globalAlpha = 0.18
        ctx.fill()
        ctx.globalAlpha = 1
      }

      if (n.id === this.actif || this.survole?.id === n.id) {
        ctx.lineWidth = 2
        ctx.strokeStyle = c.texteFort
        ctx.globalAlpha = attenue ? 0.3 : 0.9
        ctx.stroke()
      }

      const dense = this.noeuds.size > 36 && this.echelle < 0.85
      const lisible =
        n.id === this.actif ||
        this.survole?.id === n.id ||
        (voisins.has(n.id) && this.survole) ||
        (!dense && this.echelle > 0.5)
      if (lisible) {
        ctx.globalAlpha = attenue ? 0.3 : 1
        ctx.font = `${n.id === this.actif ? 600 : 400} ${Math.min(13, 11 * this.echelle + 3)}px system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.lineJoin = 'round'
        ctx.lineWidth = 3.5
        ctx.strokeStyle = c.fond
        ctx.strokeText(n.nom, p.x, p.y + r + 5)
        ctx.fillStyle = n.id === this.actif ? c.texteFort : c.texte
        ctx.fillText(n.nom, p.x, p.y + r + 5)
      }
    }
    ctx.globalAlpha = 1
  }

  boucle() {
    if (this.alpha > 0.001) this.simuler()
    this.dessiner()
    requestAnimationFrame(() => this.boucle())
  }
}
