export default function Loading() {
  return (
    <div className="wrap section">
      <div className="skeleton h-20 mb-8" />
      <div className="skeleton h-80 mb-8" />
      <div className="grid4">
        {[1, 2, 3, 4].map((i) => (
          <div className="skeleton aspect-square" key={i} />
        ))}
      </div>
    </div>
  );
}
