import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch()
try {
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('http://localhost:4173')
  await page.getByLabel('Subject name').fill('Browser test subject')
  await page.getByRole('button',{name:'Add subject',exact:true}).click()
  await page.getByRole('button',{name:'Delete Browser test subject'}).waitFor()
  await page.reload()
  await page.getByRole('button',{name:'Delete Browser test subject'}).click()
  await page.getByRole('link',{name:'Preferences'}).click()
  await page.getByLabel('Gym hours').waitFor()
  await page.getByRole('link',{name:'Assignments'}).click()
  await page.getByLabel('Title').fill('Browser assignment')
  await page.getByLabel('Deadline').fill('2030-02-02T12:00')
  await page.getByRole('button',{name:'Save assignment'}).click()
  await page.getByRole('button',{name:'Delete Browser assignment'}).waitFor()
  await page.getByRole('link',{name:'Timetable'}).click()
  await page.getByRole('button',{name:'Generate weekly schedule'}).click()
  await page.getByRole('table').waitFor()
  await page.getByRole('link',{name:'Analytics'}).click()
  await page.locator('.js-plotly-plot').first().waitFor()
  assert.deepEqual(errors,[])
} finally {await browser.close()}
