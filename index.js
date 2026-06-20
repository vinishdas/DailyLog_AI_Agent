import {ChatOpenAI} from '@langchain/openai'
import {ChatPromptTemplate} from '@langchain/core/prompts';
import express from 'express';
import dotenv from 'dotenv'
import exios from 'axios';
import {execSync} from 'node:child_process'
import { DatabaseSync } from 'node:sqlite';
import { create } from 'node:domain';





function createdb(){
    try{

        const db= new DatabaseSync('./history.db');
        db.exec(`CREATE TABLE IF NOT EXISTS standup_logs(
            id INTEGER primary key AUTOINCREMENT,
            log_date TEXT UNIQUE,
            structed_json TEXT,
            final_markdown TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP )
            `);
            console.log("in-memory data base set up :",db);
            return db;
        }
        catch(err){
            console.error("failed to set up db : ",err);
            return null;
        }
}

function getGitHistory(){
    const excludedFiles = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml','node_modules'];
    const excludedExtensions = ['.png', '.jpg', '.jpeg', '.gif', 'dist/'];
    try{
        const rawlog  = execSync('git log --since="24 hours ago" --patch' ,{
            encoding:'utf-8'
            ,maxBuffer:1024*1024*10
        });
        if(!rawlog.trim()){
            console.log("nothing has been commmited in the last 24 Hours!!");
            return null;
        }
        const diffbuff = rawlog.split('diff --git ');
        const cleangitlog = diffbuff.filter(chuck=>{
            const ispackage =  excludedFiles.some(file=>chuck.includes(file));
            const isassest  =  excludedExtensions.some(ass=>chuck.includes(ass));
            return !ispackage && !isassest;
        })
        return cleangitlog.join('diff --git ');

    }catch(err){
        console.error("failed to read system logs Because : \n"+err);
        return null;
    }
}
const gitData = getGitHistory();
// console.log("--- CLEANED DATA CAPSULE ---");
// console.log(gitData ? gitData.substring(0, 500) + "..." : "No data found.");
const currntDb =createdb();
// if(currntDb == null){
//     console.log("failed to create db");
// }




 
