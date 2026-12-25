// A separate fixture for case 08. No start time is derived from a departure.
export function sampleReplies(){
  const good={number:'XZ421',from:'ICN',to:'NRT',scheduled:'2027-01-04T15:10Z',gate:'21',
     field:'boardingStart',value:'2027-01-04T15:25Z',issued:'2027-01-04T14:57Z',source:'airline'}
  return [
    ['Tomorrow’s flight',{...good,scheduled:'2027-01-05T15:10Z',value:'2027-01-05T15:25Z'}],
    ['Departure only',{...good,field:'departure',value:'2027-01-04T15:55Z'}],
    ['Boarding reply',good],
    ['Same reply again',{...good}],
    ['Corrected reply',{...good,issued:'2027-01-04T14:59Z',value:'2027-01-04T15:31Z'}],
    ['Conflicting reply',{...good,issued:'2027-01-04T14:59Z',value:'2027-01-04T15:34Z'}],
    ['Newer confirmation',{...good,issued:'2027-01-04T15:00Z',value:'2027-01-04T15:31Z'}]
  ]
}
