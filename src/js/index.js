import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { initIntroCanvas } from './intro-canvas.js'

gsap.registerPlugin(ScrollTrigger)

const initPathAnimation = () => {
  // All path elements in the page
  const paths = [...document.querySelectorAll('path.js-path-animated')]

  // Animate the d attribute (path initial) to the value in data-path-to;
  // start when the top of its SVG reaches the bottom of the viewport and
  // end when the bottom of its SVG reaches the top of the viewport
  paths.forEach((el) => {
    const svgEl = el.closest('svg')
    const pathTo = el.dataset.pathTo

    if (pathTo) {
      gsap
        .timeline({
          // See: https://gsap.com/docs/v3/Plugins/ScrollTrigger/
          scrollTrigger: {
            trigger: svgEl,
            start: 0,
            scrub: true
          }
        })
        .to(el, {
          ease: 'none',
          attr: { d: pathTo }
        })
    }
  })
}

const initCubeAnimation = () => {
  const elClassName = 'cube-item'

  const cubeList = [...document.querySelectorAll(`.${elClassName}`)]
  const directions = { 0: 'top', 1: 'right', 2: 'bottom', 3: 'left' }
  const classNames = ['in', 'out']
    .map((p) => Object.values(directions).map((d) => `${elClassName}--${p}-${d}`))
    .reduce((a, b) => a.concat(b))

  const getDirectionKey = (ev, element) => {
    const { width, top, left } = element.getBoundingClientRect()
    const x = ev.clientX - left - width / 2
    const y = ev.clientY - top - width / 2
    return Math.round(Math.atan2(y, x) / (Math.PI / 2) + 5) % 4
  }

  const updateCubeClass = (element, ev, prefix) => {
    element.classList.remove(...classNames)
    element.classList.add(`${elClassName}--${prefix}-${directions[getDirectionKey(ev, element)]}`)
  }

  const listeners = new AbortController()

  cubeList.forEach((element) => {
    element.addEventListener('pointerenter', (ev) => updateCubeClass(element, ev, 'in'), {
      signal: listeners.signal
    })
    element.addEventListener('pointerleave', (ev) => updateCubeClass(element, ev, 'out'), {
      signal: listeners.signal
    })
  })

  return () => {
    listeners.abort()
    cubeList.forEach((element) => element.classList.remove(...classNames))
  }
}

const motion = gsap.matchMedia()

motion.add('(prefers-reduced-motion: no-preference)', () => {
  initPathAnimation()
  return initIntroCanvas()
})

motion.add(
  '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (min-width: 768px)',
  initCubeAnimation
)

const page = document.documentElement

if (page.classList.contains('is-loading')) {
  const heroImage = document.querySelector('.intro-background img')

  Promise.allSettled([document.fonts.load('1em Impact'), heroImage.decode()]).then(() => {
    // Let the canvas paint its first frame before the cover fades.
    requestAnimationFrame(() => page.classList.remove('is-loading'))
  })
}
