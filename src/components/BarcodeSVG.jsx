export default function BarcodeSVG({ code }) {
  const bars = [];
  let x = 8;

  for (let i = 0; i < code.length * 3; i++) {
    const charVal = code.charCodeAt(i % code.length) + i * 7;
    const width = (charVal % 3) + 1.5;
    bars.push(
      <rect key={i} x={x} y={5} width={width} height={44} fill="#000" />
    );
    x += width + ((charVal % 2) + 1.5);
  }

  return (
    <svg
      width="190"
      height="68"
      viewBox={`0 0 ${x + 8} 68`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="100%" height="100%" fill="#ffffff" />
      {bars}
      <text
        x="50%"
        y="63"
        fontFamily="monospace"
        fontSize="11"
        fontWeight="bold"
        fill="#000"
        textAnchor="middle"
      >
        {code}
      </text>
    </svg>
  );
}
