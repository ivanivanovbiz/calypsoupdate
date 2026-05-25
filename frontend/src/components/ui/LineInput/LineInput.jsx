import React from 'react'
import classes from './LineInput.module.scss'
const LineInput = ({...props}) => {
  return (
    <div className={classes.LineInput}>
      <input type="text"  {...props} />  
    </div>
  )
}

export default LineInput