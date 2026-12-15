import assets from './config/assets.json';

/** Scaffold placeholder: proves React renders and the museum asset path resolves. Machine A replaces this. */
export function App() {
  const museum = assets.maps.museum;
  return (
    <main className="scaffold">
      <h1>RELIC</h1>
      <p>The Lost Heritage — scaffold baseline</p>
      <img
        src={museum.path}
        width={museum.width}
        height={museum.height}
        alt="Museum hub map"
        className="scaffold-map"
      />
    </main>
  );
}
