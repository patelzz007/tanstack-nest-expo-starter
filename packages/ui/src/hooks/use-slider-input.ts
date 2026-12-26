"use client"

import { useCallback, useState, type ChangeEvent } from "react"

interface UseSliderInputProps {
  minValue: number
  maxValue: number
  initialValue: [number, number]
}

interface SliderInput {
  setSliderValues: (values: [number, number]) => void
  setInputValues: (values: [number, number]) => void
  sliderValues: [number, number]
  inputValues: [number, number]
  handleSliderChange: (values: [number, number]) => void
  handleInputChange: (e: ChangeEvent<HTMLInputElement>, index: 0 | 1) => void
  validateAndUpdateValue: (value: number, index: 0 | 1) => void
}

/**
 * Keeps a two-thumb slider and its number inputs in step. Typed text reaches the slider only
 * through `validateAndUpdateValue`, which clamps it so that the thumbs cannot cross.
 */
export function useSliderInput({
  minValue,
  maxValue,
  initialValue,
}: UseSliderInputProps): SliderInput {
  const [sliderValues, setSliderValues] =
    useState<[number, number]>(initialValue)
  const [inputValues, setInputValues] = useState<[number, number]>(initialValue)

  // Handle slider changes and sync with input values
  const handleSliderChange = useCallback((values: [number, number]) => {
    setSliderValues(values)
    setInputValues(values)
  }, [])

  // Handle input changes for min or max
  const handleInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>, index: 0 | 1) => {
      const newValue = parseFloat(e.target.value)
      if (!isNaN(newValue)) {
        const [min, max] = inputValues
        setInputValues(index === 0 ? [newValue, max] : [min, newValue])
      }
    },
    [inputValues]
  )

  // Validate and update slider values when input loses focus or user presses Enter
  const validateAndUpdateValue = useCallback(
    (value: number, index: 0 | 1) => {
      const [min, max] = sliderValues
      const updatedSlider: [number, number] =
        index === 0
          ? [Math.max(minValue, Math.min(value, max)), max]
          : [min, Math.min(maxValue, Math.max(value, min))]

      setSliderValues(updatedSlider)
      setInputValues(updatedSlider)
    },
    [sliderValues, minValue, maxValue]
  )

  return {
    setSliderValues,
    setInputValues,
    sliderValues,
    inputValues,
    handleSliderChange,
    handleInputChange,
    validateAndUpdateValue,
  }
}