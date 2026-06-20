import {ChatOpenAI} from '@langchain/openai'
import {ChatPromptTemplate} from '@langchain/core/prompts';
import express from 'express';
import dotenv from 'dotenv'
import exios from 'axios';
import {execSync} from 'node:child_process'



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
console.log("--- CLEANED DATA CAPSULE ---");
console.log(gitData ? gitData.substring(0, 500) + "..." : "No data found.");


 
