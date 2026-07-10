import { ChatGroq } from "@langchain/groq";
import { ChatPromptTemplate } from '@langchain/core/prompts';
import express from 'express';
import dotenv from 'dotenv';
import axios from 'axios'; // Fixed spelling from exios to axios
import { execSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { create } from 'node:domain';
import { z } from 'zod';
import { writeFileSync } from 'node:fs';

dotenv.config();

const StandupAnalysisSchema = z.object({
    changes: z.array(z.object({
        fileName: z.string().describe("The name of the source code file modified"),
        logicalImpact: z.string().describe("What this specific code change actually changes in the application logic"),
        scopeWeight: z.enum(["Low", "Medium", "High"]).describe("The structural complexity of the modification")
    }))
});

async function runDistillationAgent(cleanText, options = {}) {
    const { apiKey, model = 'llama-3.3-70b-versatile' } = options;
    const aiBrain = new ChatGroq({
        apiKey: apiKey,
        model: model,
        temperature: 0.15 
    });

    const deterministicModel = aiBrain.withStructuredOutput(StandupAnalysisSchema);

    // FIXED: Combined the extra array elements into a single clean human instruction string
    const promptInstructions = ChatPromptTemplate.fromMessages([
        ["system", "You are an automated code intelligence pipeline. Parse the provided raw diff adjustments and map out their functional architectural consequences into the requested schema configuration."],
        ["human", "Analyze these git diffs: {gitDiffs}\nFormat style: Professional end of the day standup format."]
    ]);

    const agentChain = promptInstructions.pipe(deterministicModel);
    
    const payloadResult = await agentChain.invoke({ gitDiffs: cleanText });
    return payloadResult.changes;
}

function createdb(){
    try {
        const db = new DatabaseSync('./history.db');
        // FIXED: Spelled structured_json correctly to match your SQL query down below
        db.exec(`CREATE TABLE IF NOT EXISTS standup_logs(
            id INTEGER primary key AUTOINCREMENT,
            log_date TEXT UNIQUE,
            structured_json TEXT, 
            final_markdown TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP )
        `);
        console.log("Database set up successfully:", db);
        return db;
    }
    catch(err) {
        console.error("failed to set up db : ", err);
        return null;
    }
}

function getGitHistory(){
    const excludedFiles = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml','node_modules'];
    const excludedExtensions = ['.png', '.jpg', '.jpeg', '.gif', 'dist/'];
    try {
        const rawlog = execSync('git log --since="24 hours ago" --patch' ,{
            encoding: 'utf-8',
            maxBuffer: 1024 * 1024 * 10
        });
        if(!rawlog.trim()){
            console.log("nothing has been committed in the last 24 Hours!!");
            return null;
        }
        const diffbuff = rawlog.split('diff --git ');
        const cleangitlog = diffbuff.filter(chuck=>{
            const ispackage = excludedFiles.some(file=>chuck.includes(file));
            const isassest = excludedExtensions.some(ass=>chuck.includes(ass));
            return !ispackage && !isassest;
        })
        return cleangitlog.join('diff --git ');

    } catch(err) {
        console.error("failed to read system logs Because : \n"+err);
        return null;
    }
}


async function generateStandupMarkdown(structuredJsonData, options = {}) {
    const { apiKey, model = 'llama-3.3-70b-versatile' } = options;
    const aiBrain = new ChatGroq({ 
        apiKey: apiKey,
        model: model, 
        temperature: 0.3 
    });

    const promptInstructions = ChatPromptTemplate.fromMessages([
        ["system", "You are an elite engineering team lead. Take the structured JSON log of code modifications and convert it into a crisp, impact-driven daily standup update. Group tasks logically, emphasize functional results, and output strictly in clean Markdown formatting using headers like ### What I Accomplished, ### Complexity, and ### Current Focus."],
        ["human", "Format this technical data into a professional standup update: {jsonData}"]
    ]);

    const agentChain = promptInstructions.pipe(aiBrain);
    const response = await agentChain.invoke({ jsonData: JSON.stringify(structuredJsonData) });
    return response.content;
}


export { getGitHistory, runDistillationAgent, generateStandupMarkdown, createdb };