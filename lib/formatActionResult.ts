import { AgentAction, WorkspaceEntry } from './AgentTypes';

const LIST_LIMIT = 80;

function formatDirectoryListing(entries: WorkspaceEntry[]): string {
    if (entries.length === 0) {
        return '\n\n(mappen är tom)';
    }

    const visible = entries.slice(0, LIST_LIMIT);
    const lines = visible.map((entry) =>
        entry.type === 'directory' ? `[mapp]  ${entry.name}/` : `[fil]   ${entry.name}`
    );

    let output = `\n\n${lines.join('\n')}`;
    if (entries.length > LIST_LIMIT) {
        output += `\n\n… och ${entries.length - LIST_LIMIT} till`;
    }
    return output;
}

export function formatActionResult(action: AgentAction, result: unknown): string {
    if (result === undefined || result === null) {
        return '';
    }

    if (action.type === 'listDirectory' && Array.isArray(result)) {
        return formatDirectoryListing(result as WorkspaceEntry[]);
    }

    if (action.type === 'readFile' && typeof result === 'string') {
        return `\n\nLäste ${action.path || 'filen'}.`;
    }

    if (action.type === 'previewContent' && typeof result === 'string') {
        return `\n\nVisade preview för ${action.path || 'kodutdrag'}.`;
    }

    if (typeof result === 'string') {
        return `\n\n${result}`;
    }

    return '';
}
