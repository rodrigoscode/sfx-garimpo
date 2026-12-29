#!/usr/bin/env node
import {realpathSync} from "node:fs";
import {createInterface} from "node:readline";
import {pathToFileURL} from "node:url";
import {createClient} from "./client.js";
import {createTools} from "./agent.js";

const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

export const createMcpHandler = ({client, tools}) => {
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    const methods = {
        initialize: ({protocolVersion} = {}) => ({
            protocolVersion: SUPPORTED_VERSIONS.includes(protocolVersion) ? protocolVersion : SUPPORTED_VERSIONS[0],
            capabilities: {tools: {}},
            serverInfo: {name: "sfx-garimpo", version: "0.1.0"},
        }),
        ping: () => ({}),
        "tools/list": () => ({
            tools: tools.map(({name, description, inputSchema}) => ({name, description, inputSchema})),
        }),
        "tools/call": async ({name, arguments: args = {}} = {}) => {
            const tool = byName.get(name);
            if (!tool) throw Object.assign(new Error(`ferramenta desconhecida: ${name}`), {code: -32602});
            try {
                const result = await tool.run(client, args);
                return {content: [{type: "text", text: JSON.stringify(result, null, 2)}], structuredContent: result};
            } catch (error) {
                return {content: [{type: "text", text: `erro: ${error.message}`}], isError: true};
            }
        },
    };

    return async (message) => {
        const isRequest = message.id !== undefined && message.id !== null;
        const method = methods[message.method];
        if (!isRequest) return null;
        if (!method) return {jsonrpc: "2.0", id: message.id, error: {code: -32601, message: `método não suportado: ${message.method}`}};
        try {
            return {jsonrpc: "2.0", id: message.id, result: await method(message.params)};
        } catch (error) {
            return {jsonrpc: "2.0", id: message.id, error: {code: error.code ?? -32603, message: error.message}};
        }
    };
};

const serveStdio = (handle) => {
    const lines = createInterface({input: process.stdin});
    lines.on("line", async (line) => {
        if (!line.trim()) return;
        let message;
        try {
            message = JSON.parse(line);
        } catch {
            process.stdout.write(JSON.stringify({jsonrpc: "2.0", id: null, error: {code: -32700, message: "JSON inválido"}}) + "\n");
            return;
        }
        const reply = await handle(message);
        if (reply) process.stdout.write(JSON.stringify(reply) + "\n");
    });
};

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
    const client = createClient({proxy: process.env.SFX_GARIMPO_PROXY ?? ""});
    serveStdio(createMcpHandler({client, tools: createTools({env: process.env})}));
}
