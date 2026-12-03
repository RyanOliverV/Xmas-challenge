import { useEffect, useRef } from 'react'
import Matter from 'matter-js'

const { Engine, Render, Runner, Composites, Events, Constraint, MouseConstraint, Mouse, Composite, Bodies } = Matter

export default function Slingshot() {
  const containerRef = useRef(null)

  useEffect(() => {
    const engine = Engine.create()
    const world = engine.world

    const render = Render.create({
      element: containerRef.current,
      engine,
      options: {
        width: 1000,
        height: 800,
        showAngleIndicator: true,
      },
    })
    Render.run(render)

    const runner = Runner.create()
    Runner.run(runner, engine)

    const ground = Bodies.rectangle(395, 600, 815, 50, { isStatic: true, render: { fillStyle: '#060a19' } })
    const rockOptions = { density: 0.004 }
    let rock = Bodies.polygon(170, 450, 8, 20, rockOptions)
    const anchor = { x: 170, y: 450 }
    const elastic = Constraint.create({
      pointA: anchor,
      bodyB: rock,
      length: 0.01,
      damping: 0.01,
      stiffness: 0.05,
    })

    const pyramid = Composites.pyramid(500, 300, 9, 10, 0, 0, (x, y) => Bodies.rectangle(x, y, 25, 40))
    const ground2 = Bodies.rectangle(610, 250, 200, 20, { isStatic: true, render: { fillStyle: '#060a19' } })
    const pyramid2 = Composites.pyramid(550, 0, 5, 10, 0, 0, (x, y) => Bodies.rectangle(x, y, 25, 40))

    Composite.add(engine.world, [ground, pyramid, ground2, pyramid2, rock, elastic])

    // Replace the rock with a new one once it has been launched
    Events.on(engine, 'afterUpdate', () => {
      if (
        mouseConstraint.mouse.button === -1 &&
        (rock.position.x > 190 || rock.position.y < 430)
      ) {
        rock = Bodies.polygon(170, 450, 7, 20, rockOptions)
        Composite.add(engine.world, rock)
        elastic.bodyB = rock
      }
    })

    const mouse = Mouse.create(render.canvas)
    const mouseConstraint = MouseConstraint.create(engine, {
      mouse,
      constraint: { stiffness: 0.2, render: { visible: false } },
    })
    Composite.add(world, mouseConstraint)
    render.mouse = mouse

    Render.lookAt(render, { min: { x: 0, y: 0 }, max: { x: 800, y: 600 } })

    return () => {
      Render.stop(render)
      Runner.stop(runner)
      Composite.clear(world, false)
      Engine.clear(engine)
      render.canvas.remove()
      render.textures = {}
    }
  }, [])

  return <div ref={containerRef} />
}
