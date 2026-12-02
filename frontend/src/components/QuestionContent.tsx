import type { QuestionBlock } from '../types/mathBank';

export function QuestionContent({ prompt, blocks }: { prompt: string; blocks?: QuestionBlock[] }) {
  let paragraph = 0;
  const lines = prompt.split('\n');
  if (!blocks?.length || blocks.every(({ kind }) => kind === 'text')) return <p className="whitespace-pre-wrap">{prompt}</p>;
  const sameParagraphCount = lines.length === blocks.filter(({ kind }) => kind === 'text').length;
  return <div className="min-w-0 space-y-2">
    {!sameParagraphCount && <p className="whitespace-pre-wrap">{prompt}</p>}
    {blocks.map((block, index) => {
      if (block.kind === 'text') return sameParagraphCount && <p className="whitespace-pre-wrap" key={index}>{lines[paragraph++]}</p>;
      if (block.kind === 'image') return <figure key={index} className="mx-auto max-w-xl">
        <a className="block rounded-lg text-xs text-emerald-800 underline" href={block.src} target="_blank" rel="noreferrer">
          <img src={block.src} alt={block.alt} loading="lazy" className="mx-auto max-h-80 w-auto max-w-full object-contain" />
          Phóng to ảnh
        </a>
      </figure>;
      return <div key={index} className="overflow-x-auto">
        <table className="w-full text-sm" aria-label="Bảng dữ liệu câu hỏi">
          <tbody>{block.rows.map(({ cells }, row) => <tr key={row}>
            {cells.map((cell, column) => <td key={column} className="border border-emerald-200 px-2 py-1.5 text-center whitespace-pre-wrap">{cell}</td>)}
          </tr>)}</tbody>
        </table>
      </div>;
    })}
  </div>;
}
