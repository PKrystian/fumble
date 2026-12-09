export function Paragraphs({ text }: { text: string }) {
  return (
    <div className="mt-3 space-y-3 leading-7 text-ink-300">
      {text.split('\n\n').map((block) => {
        const lines = block.split('\n');
        return lines.every((line) => line.startsWith('- ')) ? (
          <ul key={block} className="list-disc space-y-1 pl-5">
            {lines.map((line) => (
              <li key={line}>{line.slice(2)}</li>
            ))}
          </ul>
        ) : (
          <p key={block}>{block}</p>
        );
      })}
    </div>
  );
}
