import Matter from 'matter-js'

const { Body, Composite, Constraint, Engine, Query } = Matter

export function hasLaunched(rock, anchor) {
  return rock.position.x > anchor.x + 20 || rock.position.y < anchor.y - 20
}

export function predictTrajectory(rock, elastic, engine, delta, obstacles) {
  const prediction = Engine.create({
    gravity: { ...engine.gravity },
    constraintIterations: engine.constraintIterations,
    timing: { timeScale: engine.timing.timeScale },
  })
  const projectile = Body.create({
    position: { ...rock.position },
    vertices: rock.vertices.map(({ x, y }) => ({ x, y })),
    mass: rock.mass,
    inertia: rock.inertia,
    frictionAir: rock.frictionAir,
    timeScale: rock.timeScale,
    render: { fillStyle: rock.render.fillStyle },
  })

  // The copied vertices are already rotated; preserve the integration state without rotating again.
  projectile.angle = rock.angle
  projectile.anglePrev = rock.anglePrev
  projectile.positionPrev = { ...rock.positionPrev }
  projectile.deltaTime = rock.deltaTime
  projectile.constraintImpulse = { ...rock.constraintImpulse }
  projectile.force = { ...rock.force }
  projectile.torque = rock.torque

  const spring = Constraint.create({
    pointA: { ...elastic.pointA },
    pointB: { ...elastic.pointB },
    bodyB: projectile,
    angleB: elastic.angleB,
    length: elastic.length,
    stiffness: elastic.stiffness,
    damping: elastic.damping,
    angularStiffness: elastic.angularStiffness,
  })
  spring.angleB = elastic.angleB
  Composite.add(prediction.world, [projectile, spring])

  const points = [{ ...elastic.pointA }]
  let launched = false

  for (let frame = 0; frame < 240; frame += 1) {
    Engine.update(prediction, delta)
    if (!launched && hasLaunched(projectile, elastic.pointA)) {
      Composite.remove(prediction.world, spring)
      launched = true
    }
    if (launched) points.push({ ...projectile.position })
    if (Query.collides(projectile, obstacles).length > 0) break
  }

  Composite.clear(prediction.world, false)
  Engine.clear(prediction)
  return points
}
