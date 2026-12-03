export const initIntroCanvas = () => {
  // See: https://codepen.io/ksenia-k/pen/dyaeGgO

  const canvas = document.querySelector('#introBackground canvas')
  if (!canvas || !canvas.clientWidth || !canvas.clientHeight) return

  const gl = canvas.getContext('webgl')
  if (!gl || !gl.getExtension('OES_texture_float')) return

  const listeners = new AbortController()
  const resizeObserver = new ResizeObserver(resize)
  const buffers = []
  const shaders = []
  const programs = []
  const renderTargets = []
  const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  let frameId = null
  let previewTime = 0
  let hasRendered = false
  let prevTimestamp

  canvas.width = canvas.clientWidth
  canvas.height = canvas.clientHeight

  const params = {
    SIM_RESOLUTION: 256,
    DYE_RESOLUTION: 1024,
    DENSITY_DISSIPATION: 0.995,
    VELOCITY_DISSIPATION: 0.9,
    PRESSURE_ITERATIONS: 5,
    SPLAT_RADIUS: 3.5 / canvas.height,
    color: { r: 0.95, g: 0.8, b: 0.45 }
  }

  const pointer = {
    x: 0.75 * canvas.width,
    y: 0.5 * canvas.height,
    dx: 0,
    dy: 0,
    moved: false,
    firstMove: false
  }
  let outputColor, velocity, divergence, pressure
  let vertexShader, splatProgram, divergenceProgram, pressureProgram
  let gradientSubtractProgram, advectionProgram, displayProgram

  try {
    vertexShader = createShader(document.getElementById('vertShader').textContent, gl.VERTEX_SHADER)
    splatProgram = createProgram('fragShaderPoint')
    divergenceProgram = createProgram('fragShaderDivergence')
    pressureProgram = createProgram('fragShaderPressure')
    gradientSubtractProgram = createProgram('fragShaderGradientSubtract')
    advectionProgram = createProgram('fragShaderAdvection')
    displayProgram = createProgram('fragShaderDisplay')

    initQuad()
    initFBOs()
  } catch {
    dispose()
    return
  }

  const options = { signal: listeners.signal }
  resizeObserver.observe(canvas)
  window.addEventListener('scroll', syncRendering, { ...options, passive: true })
  document.addEventListener('visibilitychange', syncRendering, options)
  canvas.addEventListener('webglcontextlost', dispose, options)
  canvas.addEventListener('pointermove', updatePointer, options)
  canvas.addEventListener('touchmove', updatePointer, { ...options, passive: true })
  syncRendering()

  return dispose

  function updatePointer(event) {
    if (event.pointerType === 'touch') return

    const position = event.targetTouches?.[0] ?? event
    const { left, top } = canvas.getBoundingClientRect()
    const x = position.clientX - left
    const y = position.clientY - top
    pointer.dx = 5 * (x - pointer.x)
    pointer.dy = 5 * (y - pointer.y)
    pointer.x = x
    pointer.y = y
    pointer.moved = true
    pointer.firstMove = true
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height || (width === canvas.width && height === canvas.height)) return

    const aspectChanged = width * canvas.height !== height * canvas.width
    canvas.width = width
    canvas.height = height
    params.SPLAT_RADIUS = 3.5 / height

    if (aspectChanged) {
      clearRenderTargets()
      try {
        initFBOs()
      } catch {
        dispose()
        return
      }
    }

    syncRendering()
  }

  function syncRendering() {
    // The sticky hero stays in the viewport while the page content scrolls over it.
    if (document.hidden || window.scrollY >= canvas.height) {
      stopRendering()
    } else if (frameId === null) {
      frameId = requestAnimationFrame(render)
    }
  }

  function stopRendering() {
    cancelAnimationFrame(frameId)
    frameId = null
    prevTimestamp = undefined
  }

  function clearRenderTargets() {
    for (const { texture, fbo } of renderTargets) {
      gl.deleteTexture(texture)
      gl.deleteFramebuffer(fbo)
    }
    renderTargets.length = 0
  }

  function dispose() {
    listeners.abort()
    resizeObserver.disconnect()
    stopRendering()
    canvas.classList.remove('intro-background__canvas--active')
    clearRenderTargets()
    buffers.splice(0).forEach((buffer) => gl.deleteBuffer(buffer))
    programs.splice(0).forEach((program) => gl.deleteProgram(program))
    shaders.splice(0).forEach((shader) => gl.deleteShader(shader))
  }

  function createProgram(elId) {
    const shader = createShader(document.getElementById(elId).textContent, gl.FRAGMENT_SHADER)
    const program = createShaderProgram(vertexShader, shader)
    const uniforms = getUniforms(program)
    return {
      program,
      uniforms
    }
  }

  function createShaderProgram(vertexShader, fragmentShader) {
    const program = gl.createProgram()
    programs.push(program)
    gl.bindAttribLocation(program, 0, 'aPosition')
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program))
    }

    return program
  }

  function getUniforms(program) {
    const uniforms = {}
    let uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < uniformCount; i++) {
      let uniformName = gl.getActiveUniform(program, i).name
      uniforms[uniformName] = gl.getUniformLocation(program, uniformName)
    }
    return uniforms
  }

  function createShader(sourceCode, type) {
    const shader = gl.createShader(type)
    shaders.push(shader)
    gl.shaderSource(shader, sourceCode)
    gl.compileShader(shader)

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader))
    }

    return shader
  }

  function initQuad() {
    const vertices = gl.createBuffer()
    const indices = gl.createBuffer()
    buffers.push(vertices, indices)
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.enableVertexAttribArray(0)
  }

  function blit(target) {
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    } else {
      gl.viewport(0, 0, target.width, target.height)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
  }

  function initFBOs() {
    const simRes = getResolution(params.SIM_RESOLUTION)
    const dyeRes = getResolution(params.DYE_RESOLUTION)

    outputColor = createDoubleFBO(dyeRes.width, dyeRes.height)
    velocity = createDoubleFBO(simRes.width, simRes.height)
    divergence = createFBO(simRes.width, simRes.height)
    pressure = createDoubleFBO(simRes.width, simRes.height)
  }

  function getResolution(resolution) {
    let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight
    if (aspectRatio < 1) aspectRatio = 1 / aspectRatio

    const min = Math.min(resolution, Math.max(1, Math.floor(maxTextureSize / aspectRatio)))
    const max = Math.min(maxTextureSize, Math.round(min * aspectRatio))

    if (gl.drawingBufferWidth > gl.drawingBufferHeight) return { width: max, height: min }
    else return { width: min, height: max }
  }

  function createFBO(w, h) {
    gl.activeTexture(gl.TEXTURE0)

    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.FLOAT, null)

    const fbo = gl.createFramebuffer()
    renderTargets.push({ texture, fbo })
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Unable to create the fluid simulation framebuffer')
    }

    return {
      fbo,
      width: w,
      height: h,
      attach(id) {
        gl.activeTexture(gl.TEXTURE0 + id)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        return id
      }
    }
  }

  function createDoubleFBO(w, h) {
    let fbo1 = createFBO(w, h)
    let fbo2 = createFBO(w, h)

    return {
      width: w,
      height: h,
      texelSizeX: 1 / w,
      texelSizeY: 1 / h,
      read: () => {
        return fbo1
      },
      write: () => {
        return fbo2
      },
      swap() {
        let temp = fbo1
        fbo1 = fbo2
        fbo2 = temp
      }
    }
  }

  function render(timestamp) {
    const dt = Math.min((timestamp - (prevTimestamp ?? timestamp)) / 1000, 1 / 30)
    prevTimestamp = timestamp
    previewTime += dt

    if (!pointer.firstMove && previewTime < 3) {
      const seconds = timestamp / 1000
      pointer.moved = true
      const newX =
        (0.25 + 0.2 * Math.cos(5 * seconds) * Math.sin(8 * seconds)) * canvas.width
      const newY = (0.45 + 0.17 * Math.sin(10 * seconds)) * canvas.height
      pointer.dx = 5 * (newX - pointer.x)
      pointer.dy = 4 * (newY - pointer.y)
      pointer.x = newX
      pointer.y = newY
    }

    if (pointer.moved) {
      pointer.moved = false

      gl.useProgram(splatProgram.program)
      gl.uniform1i(splatProgram.uniforms.u_input_txr, velocity.read().attach(0))
      gl.uniform1f(splatProgram.uniforms.u_ratio, canvas.width / canvas.height)
      gl.uniform2f(splatProgram.uniforms.u_point, pointer.x / canvas.width, 1 - pointer.y / canvas.height)
      gl.uniform3f(splatProgram.uniforms.u_point_value, pointer.dx, -pointer.dy, 1)
      gl.uniform1f(splatProgram.uniforms.u_point_size, params.SPLAT_RADIUS)

      blit(velocity.write())
      velocity.swap()

      gl.uniform1i(splatProgram.uniforms.u_input_txr, outputColor.read().attach(0))
      gl.uniform3f(
        splatProgram.uniforms.u_point_value,
        1 - params.color.r,
        1 - params.color.g,
        1 - params.color.b
      )
      blit(outputColor.write())
      outputColor.swap()
    }

    gl.useProgram(divergenceProgram.program)
    gl.uniform2f(divergenceProgram.uniforms.u_vertex_texel, velocity.texelSizeX, velocity.texelSizeY)
    gl.uniform1i(divergenceProgram.uniforms.u_velocity_txr, velocity.read().attach(0))
    blit(divergence)

    gl.useProgram(pressureProgram.program)
    gl.uniform2f(pressureProgram.uniforms.u_vertex_texel, velocity.texelSizeX, velocity.texelSizeY)
    gl.uniform1i(pressureProgram.uniforms.u_divergence_txr, divergence.attach(0))
    for (let i = 0; i < params.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(pressureProgram.uniforms.u_pressure_txr, pressure.read().attach(1))
      blit(pressure.write())
      pressure.swap()
    }

    gl.useProgram(gradientSubtractProgram.program)
    gl.uniform2f(gradientSubtractProgram.uniforms.u_vertex_texel, velocity.texelSizeX, velocity.texelSizeY)
    gl.uniform1i(gradientSubtractProgram.uniforms.u_pressure_txr, pressure.read().attach(0))
    gl.uniform1i(gradientSubtractProgram.uniforms.u_velocity_txr, velocity.read().attach(1))
    blit(velocity.write())
    velocity.swap()

    gl.useProgram(advectionProgram.program)
    gl.uniform2f(advectionProgram.uniforms.u_vertex_texel, velocity.texelSizeX, velocity.texelSizeY)
    gl.uniform2f(advectionProgram.uniforms.u_output_textel, velocity.texelSizeX, velocity.texelSizeY)

    gl.uniform1i(advectionProgram.uniforms.u_velocity_txr, velocity.read().attach(0))
    gl.uniform1i(advectionProgram.uniforms.u_input_txr, velocity.read().attach(0))
    gl.uniform1f(advectionProgram.uniforms.u_dt, dt)
    gl.uniform1f(advectionProgram.uniforms.u_dissipation, params.VELOCITY_DISSIPATION)
    blit(velocity.write())
    velocity.swap()

    gl.uniform2f(advectionProgram.uniforms.u_output_textel, outputColor.texelSizeX, outputColor.texelSizeY)
    gl.uniform1i(advectionProgram.uniforms.u_velocity_txr, velocity.read().attach(0))
    gl.uniform1i(advectionProgram.uniforms.u_input_txr, outputColor.read().attach(1))
    gl.uniform1f(advectionProgram.uniforms.u_dissipation, params.DENSITY_DISSIPATION)
    blit(outputColor.write())
    outputColor.swap()

    gl.useProgram(displayProgram.program)
    gl.uniform1i(displayProgram.uniforms.u_output_texture, outputColor.read().attach(0))

    blit()

    if (!hasRendered) {
      canvas.classList.add('intro-background__canvas--active')
      hasRendered = true
    }
    frameId = requestAnimationFrame(render)
  }
}
